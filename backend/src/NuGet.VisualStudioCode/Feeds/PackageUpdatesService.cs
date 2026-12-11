// Copyright (c) Bruno Sales <me@baliestri.dev>. Licensed under the zlib/libpng License.
// See the LICENSE file in the repository root for full license text.

using System.Collections.Concurrent;
using NuGet.Protocol.Core.Types;
using NuGet.Versioning;
using NuGet.VisualStudioCode.Logging;
using NuGet.VisualStudioCode.Protocol;

namespace NuGet.VisualStudioCode.Feeds;

internal sealed class PackageUpdatesService(
  FeedRegistry feeds,
  FeedQuery query,
  NuGetLogAdapter logger,
  TimedCache<IReadOnlyList<NuGetVersion>> cache,
  TimedCache<IReadOnlyList<TimedVersion>>? publishedCache = null,
  TimeProvider? clock = null
) {
  private const int MAX_PARALLEL = 8;

  private readonly TimeProvider _clock = clock ?? TimeProvider.System;

  private readonly TimedCache<IReadOnlyList<TimedVersion>> _publishedCache =
    publishedCache ??
    new TimedCache<IReadOnlyList<TimedVersion>>(TimeSpan.FromMinutes(2), clock ?? TimeProvider.System);

  public async Task<PackagesUpdatesResult> GetAsync(IReadOnlyCollection<string> packageIds,
    PackagesUpdatesParams parameters,
    IReadOnlyDictionary<string, IReadOnlyCollection<UpdateLineRequest>>? lineRequests,
    Func<PackageLatest, Task> report, CancellationToken ct) {
    var failed = new ConcurrentDictionary<string, FeedFailure>(StringComparer.OrdinalIgnoreCase);
    using var gate = new SemaphoreSlim(MAX_PARALLEL);
    var tasks = new List<Task<PackageLatest>>();
    foreach (var id in packageIds) {
      IReadOnlyCollection<UpdateLineRequest>? requests = null;
      lineRequests?.TryGetValue(id, out requests);
      tasks.Add(LatestGatedAsync(gate, id, parameters, requests, failed, report, ct));
    }

    var packages = await Task.WhenAll(tasks).ConfigureAwait(false);
    return new PackagesUpdatesResult(packages.OrderBy(package => package.Id, StringComparer.OrdinalIgnoreCase).ToList(),
      failed.Values.OrderBy(failure => failure.Feed, StringComparer.OrdinalIgnoreCase).ToList());
  }

  private async Task<PackageLatest> LatestGatedAsync(SemaphoreSlim gate, string id, PackagesUpdatesParams parameters,
    IReadOnlyCollection<UpdateLineRequest>? requests, ConcurrentDictionary<string, FeedFailure> failed,
    Func<PackageLatest, Task> report, CancellationToken ct) {
    await gate.WaitAsync(ct).ConfigureAwait(false);
    try {
      var latest = await LatestAsync(id, parameters, requests, failed, ct).ConfigureAwait(false);
      await report(latest).ConfigureAwait(false);
      return latest;
    }
    finally {
      gate.Release();
    }
  }

  private async Task<PackageLatest> LatestAsync(string id, PackagesUpdatesParams parameters,
    IReadOnlyCollection<UpdateLineRequest>? requests, ConcurrentDictionary<string, FeedFailure> failed,
    CancellationToken ct) {
    var repositories = feeds.Select(null, id)
      .Where(repository => !failed.ContainsKey(repository.PackageSource.Name))
      .ToList();

    var needsPublishDate = requests is not null && requests.Any(request => request.MinAgeDays > 0);
    if (needsPublishDate) {
      return await LatestWithPublishDatesAsync(id, repositories, parameters, requests!, failed, ct)
        .ConfigureAwait(false);
    }

    var outcome = await query
      .RunAsync(repositories, (repository, token) => VersionsAsync(repository, id, parameters.NoCache, token), ct)
      .ConfigureAwait(false);

    foreach (var failure in outcome.Failures)
      failed.TryAdd(failure.Feed, failure);

    var versions = new List<FeedVersion>();
    var lines = requests is { Count: > 0 } ? new List<LineVersion>() : null;
    foreach (var result in outcome.Results) {
      var eligible = result.Value.Where(version => parameters.Prerelease || !version.IsPrerelease).ToList();
      var latest = eligible.Max();
      if (latest is not null) {
        versions.Add(new FeedVersion(result.Feed, latest.ToNormalizedString()));
      }

      if (lines is null) {
        continue;
      }

      foreach (var request in requests!) {
        var inLine = eligible.Where(version => VersionLine.Contains(request.Line, version)).Max();
        if (inLine is not null) {
          lines.Add(new LineVersion(result.Feed, request.Line, inLine.ToNormalizedString()));
        }
      }
    }

    return new PackageLatest(id, versions, lines is { Count: > 0 } ? lines : null);
  }

  private async Task<PackageLatest> LatestWithPublishDatesAsync(string id, IReadOnlyList<SourceRepository> repositories,
    PackagesUpdatesParams parameters, IReadOnlyCollection<UpdateLineRequest> requests,
    ConcurrentDictionary<string, FeedFailure> failed, CancellationToken ct) {
    var outcome = await query
      .RunAsync(repositories, (repository, token) => PublishedVersionsAsync(repository, id, parameters.NoCache, token),
        ct)
      .ConfigureAwait(false);

    foreach (var failure in outcome.Failures)
      failed.TryAdd(failure.Feed, failure);

    var now = _clock.GetUtcNow();
    var versions = new List<FeedVersion>();
    var lines = new List<LineVersion>();
    foreach (var result in outcome.Results) {
      var eligible = result.Value.Where(item => parameters.Prerelease || !item.Version.IsPrerelease).ToList();
      var latest = eligible.Select(item => item.Version).Max();
      if (latest is not null) {
        versions.Add(new FeedVersion(result.Feed, latest.ToNormalizedString()));
      }

      foreach (var request in requests) {
        var inLine = eligible
          .Where(item => VersionLine.Contains(request.Line, item.Version) && item.IsEligible(now, request.MinAgeDays))
          .Select(item => item.Version)
          .Max();
        if (inLine is not null) {
          lines.Add(new LineVersion(result.Feed, request.Line, inLine.ToNormalizedString(),
            request.MinAgeDays > 0 ? request.MinAgeDays : null));
        }
      }
    }

    return new PackageLatest(id, versions, lines.Count > 0 ? lines : null);
  }

  private Task<IReadOnlyList<NuGetVersion>> VersionsAsync(SourceRepository repository, string id, bool noCache,
    CancellationToken ct)
    => cache.GetAsync($"{repository.PackageSource.Name}|{id}", noCache,
      () => LoadVersionsAsync(repository, id, noCache, ct));

  private async Task<IReadOnlyList<NuGetVersion>> LoadVersionsAsync(SourceRepository repository, string id,
    bool noCache, CancellationToken ct) {
    var resource = await repository.GetResourceAsync<FindPackageByIdResource>(ct).ConfigureAwait(false) ??
                   throw new InvalidOperationException("The feed does not list package versions.");
    using var context = new SourceCacheContext();
    context.NoCache = noCache;
    context.RefreshMemoryCache = noCache;
    var versions = await resource.GetAllVersionsAsync(id, context, logger, ct).ConfigureAwait(false);
    return versions.ToList();
  }

  private Task<IReadOnlyList<TimedVersion>> PublishedVersionsAsync(SourceRepository repository, string id, bool noCache,
    CancellationToken ct)
    => _publishedCache.GetAsync($"{repository.PackageSource.Name}|{id}", noCache,
      () => LoadPublishedVersionsAsync(repository, id, noCache, ct));

  private async Task<IReadOnlyList<TimedVersion>> LoadPublishedVersionsAsync(SourceRepository repository, string id,
    bool noCache, CancellationToken ct) {
    var resource = await repository.GetResourceAsync<PackageMetadataResource>(ct).ConfigureAwait(false);
    if (resource is null) {
      var versions = await LoadVersionsAsync(repository, id, noCache, ct).ConfigureAwait(false);
      return versions.Select(version => new TimedVersion(version, null)).ToList();
    }

    using var context = new SourceCacheContext();
    context.NoCache = noCache;
    context.RefreshMemoryCache = noCache;
    var metadata = await resource
      .GetMetadataAsync(id, true, false, context, logger, ct)
      .ConfigureAwait(false);
    return metadata
      .Where(item => item.Identity.HasVersion)
      .Select(item => new TimedVersion(item.Identity.Version, item.Published))
      .ToList();
  }
}
