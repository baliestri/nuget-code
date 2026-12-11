// Copyright (c) Bruno Sales <me@baliestri.dev>. Licensed under the zlib/libpng License.
// See the LICENSE file in the repository root for full license text.

using NuGet.Versioning;
using NuGet.VisualStudioCode.Feeds;
using NuGet.VisualStudioCode.Logging;
using NuGet.VisualStudioCode.Projects;
using NuGet.VisualStudioCode.Protocol;
using NuGet.VisualStudioCode.Rpc;
using NuGet.VisualStudioCode.Sessions;

namespace NuGet.VisualStudioCode.Methods;

internal static class PackagesMethods {
  public static void Register(RpcConnection connection, SessionManager sessions, PackageSearchService search,
    PackageDetailsService details, PackageUpdatesService updates, VulnerabilityService vulnerabilities,
    BackendLog log) {
    connection.OnRequest(MethodNames.PACKAGES_VULNERABILITIES,
      ProtocolJsonContext.Default.PackagesVulnerabilitiesParams,
      ProtocolJsonContext.Default.PackagesVulnerabilitiesResult,
      (parameters, ct) => vulnerabilities.CheckAsync(Resolved(sessions), parameters.NoCache, ct));
    connection.OnRequest(MethodNames.PACKAGES_UPDATES, ProtocolJsonContext.Default.PackagesUpdatesParams,
      ProtocolJsonContext.Default.PackagesUpdatesResult,
      (parameters, ct) => UpdatesAsync(connection, sessions, updates, parameters, log, ct));
    connection.OnRequest(MethodNames.PACKAGES_INSTALLED, ProtocolJsonContext.Default.Empty,
      ProtocolJsonContext.Default.PackagesInstalledResult,
      (_, _) => Task.FromResult(new PackagesInstalledResult(sessions.Require().Projects
        .Select(project => Describe(project, log)).ToList())));
    connection.OnRequest(MethodNames.PACKAGES_SEARCH, ProtocolJsonContext.Default.PackagesSearchParams,
      ProtocolJsonContext.Default.PackagesSearchResult, search.SearchAsync);
    connection.OnRequest(MethodNames.PACKAGES_DETAILS, ProtocolJsonContext.Default.PackagesDetailsParams,
      ProtocolJsonContext.Default.PackageDetailsResult, details.GetAsync);
  }

  private static async Task<PackagesUpdatesResult> UpdatesAsync(RpcConnection connection, SessionManager sessions,
    PackageUpdatesService updates, PackagesUpdatesParams parameters, BackendLog log, CancellationToken ct) {
    var projects = sessions.Require().Projects;
    var ids = (parameters.Transitive
        ? projects.SelectMany(model => Assets(model)?.Transitive ?? []).Select(package => package.Id)
        : projects.SelectMany(model => model.Packages).Where(package => !package.Implicit)
          .Select(package => package.Id))
      .Distinct(StringComparer.OrdinalIgnoreCase)
      .ToList();
    var lineRequests = parameters.Transitive ? null : CollectLineRequests(projects, log);
    await ProgressAsync(connection, parameters.ProgressToken, ProgressKinds.BEGIN, null).ConfigureAwait(false);
    try {
      return await updates
        .GetAsync(ids, parameters, lineRequests,
          package => ProgressAsync(connection, parameters.ProgressToken, ProgressKinds.REPORT, package),
          ct)
        .ConfigureAwait(false);
    }
    finally {
      await ProgressAsync(connection, parameters.ProgressToken, ProgressKinds.END, null).ConfigureAwait(false);
    }
  }

  private static Dictionary<string, IReadOnlyCollection<UpdateLineRequest>> CollectLineRequests(
    IReadOnlyList<EvaluatedProject> projects, BackendLog log) {
    var reader = new PackageUpdateMetadataReader(message => log.Write(LogLevels.WARNING, LogContexts.BACKEND, message));
    var map = new Dictionary<string, HashSet<UpdateLineRequest>>(StringComparer.OrdinalIgnoreCase);

    foreach (var model in projects) {
      var assets = Assets(model);
      foreach (var package in model.Packages) {
        if (package.Implicit) {
          continue;
        }

        var metadata = reader.Read(model.Info.Path, package.Id, model.Info.CentralPackageManagement);
        if (string.Equals(metadata.Policy, UpdatePolicies.NONE, StringComparison.Ordinal)) {
          continue;
        }

        if (string.Equals(metadata.Policy, UpdatePolicies.ALL, StringComparison.Ordinal)) {
          if (metadata.MinAgeDays > 0) {
            AddLineRequest(map, package.Id, new UpdateLineRequest(VersionLine.ANY, metadata.MinAgeDays));
          }

          continue;
        }

        var currentText = assets?.Resolved.GetValueOrDefault(package.Id) ?? package.RequestedVersion;
        if (!NuGetVersion.TryParse(currentText, out var current)) {
          continue;
        }

        var line = VersionLine.KeyOf(metadata.Policy, current);
        if (line is not null) {
          AddLineRequest(map, package.Id, new UpdateLineRequest(line, metadata.MinAgeDays));
        }
      }
    }

    return map.ToDictionary(pair => pair.Key, pair => (IReadOnlyCollection<UpdateLineRequest>)pair.Value,
      StringComparer.OrdinalIgnoreCase);
  }

  private static void AddLineRequest(Dictionary<string, HashSet<UpdateLineRequest>> map, string id,
    UpdateLineRequest request) {
    if (!map.TryGetValue(id, out var set)) {
      set = [];
      map[id] = set;
    }

    set.Add(request);
  }

  private static Task ProgressAsync(RpcConnection connection, string? token, string kind, PackageLatest? package)
    => token is null
      ? Task.CompletedTask
      : connection.NotifyAsync(MethodNames.PROGRESS, new ProgressParams(token, kind, package),
        ProtocolJsonContext.Default.ProgressParams);

  private static ProjectPackages Describe(EvaluatedProject model, BackendLog log) {
    var assets = Assets(model);
    var locator = new VersionOriginLocator();
    var metadataReader =
      new PackageUpdateMetadataReader(message => log.Write(LogLevels.WARNING, LogContexts.BACKEND, message));
    var packages = model.Packages
      .Select(package => Describe(model.Info, package, assets?.Resolved.GetValueOrDefault(package.Id), locator,
        metadataReader))
      .ToList();
    return new ProjectPackages(model.Info.Path, packages, assets?.Transitive ?? []);
  }

  /// <summary>Every package version the last restore resolved, referenced or transitive, in any project.</summary>
  private static List<(string Id, string Version)> Resolved(SessionManager sessions)
    => sessions.Require().Projects
      .SelectMany(model => Assets(model)?.Resolved ?? new Dictionary<string, string>(StringComparer.Ordinal))
      .Select(package => (package.Key, package.Value))
      .ToList();

  private static ResolvedAssets? Assets(EvaluatedProject model)
    => AssetsReader.Read(model.AssetsPath, model.Packages.Select(package => package.Id).ToList());

  private static InstalledPackage Describe(ProjectInfo project, DeclaredPackage package, string? resolvedVersion,
    VersionOriginLocator locator, PackageUpdateMetadataReader metadataReader) {
    if (package.Implicit) {
      return new InstalledPackage(package.Id, package.RequestedVersion, resolvedVersion, package.Frameworks, true,
        resolvedVersion is not null, null);
    }

    var origin = locator.Locate(project.Path, package.Id, project.CentralPackageManagement, package.HasVersionOverride);
    var metadata = metadataReader.Read(project.Path, package.Id, project.CentralPackageManagement);
    return new InstalledPackage(
      package.Id,
      package.RequestedVersion,
      resolvedVersion,
      package.Frameworks,
      false,
      resolvedVersion is not null,
      origin,
      string.Equals(metadata.Policy, UpdatePolicies.ALL, StringComparison.Ordinal) ? null : metadata.Policy,
      metadata.Note,
      metadata.MinAgeDays > 0 ? metadata.MinAgeDays : null,
      metadata.Group
    );
  }
}
