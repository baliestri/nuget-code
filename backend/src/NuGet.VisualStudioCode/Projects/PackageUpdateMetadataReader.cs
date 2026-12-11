// Copyright (c) Bruno Sales <me@baliestri.dev>. Licensed under the zlib/libpng License.
// See the LICENSE file in the repository root for full license text.

using System.Globalization;

namespace NuGet.VisualStudioCode.Projects;

/// <summary>
///   Reads extension-only update metadata (<c>UpdatePolicy</c>, <c>UpdateNote</c>, <c>UpdateMinAge</c>,
///   <c>UpdateGroup</c>) from project, central package management, and imported MSBuild files.
/// </summary>
internal sealed class PackageUpdateMetadataReader(ProjectFileSet files, Action<string>? warn = null) {
  private const string UPDATE_POLICY = "UpdatePolicy";
  private const string UPDATE_NOTE = "UpdateNote";
  private const string UPDATE_MIN_AGE = "UpdateMinAge";
  private const string UPDATE_GROUP = "UpdateGroup";

  private const string PROPERTY_OPEN = "$(";

  private readonly PackageDeclarationFinder _finder = new(files);
  private readonly HashSet<string> _warned = new(StringComparer.Ordinal);

  public PackageUpdateMetadataReader(Action<string>? warn = null)
    : this(new ProjectFileSet(), warn) {
  }

  public PackageUpdateMetadata Read(string projectPath, string packageId, bool centralPackageManagement) {
    var sources = SourcesOf(projectPath, centralPackageManagement);
    var policy = ReadPolicy(sources, packageId);
    var note = ReadNote(sources, packageId);
    var minAge = ReadMinAge(sources, packageId);
    var group = ReadGroup(sources, packageId);

    return new PackageUpdateMetadata(policy, note, minAge, group);
  }

  private static List<(string File, string ElementName)> SourcesOf(string projectPath, bool centralPackageManagement) {
    var sources = new List<(string File, string ElementName)> {
      (projectPath, PackageDeclarationFinder.PACKAGE_REFERENCE)
    };

    if (centralPackageManagement) {
      var central = PackageDeclarationFinder.CentralFile(projectPath);
      if (central is not null) {
        sources.Add((central, PackageDeclarationFinder.PACKAGE_VERSION));
      }
    }

    foreach (var imported in PackageDeclarationFinder.ImportedFilesAbove(projectPath))
      sources.Add((imported, PackageDeclarationFinder.PACKAGE_REFERENCE));

    return sources;
  }

  private string ReadPolicy(IReadOnlyList<(string File, string ElementName)> sources, string packageId) {
    foreach (var (file, elementName) in sources) {
      var slots = _finder.FindMetadata(file, elementName, packageId, UPDATE_POLICY);
      if (slots.Count == 0) {
        continue;
      }

      var policies = new List<string>(slots.Count);
      foreach (var slot in slots) {
        var raw = slot.Value.Trim();
        if (raw.Contains(PROPERTY_OPEN, StringComparison.Ordinal)) {
          WarnOnce(
            $"Ignoring unresolved {UPDATE_POLICY}='{raw}' on '{packageId}' in '{file}'; using '{UpdatePolicies.ALL}'.");
          policies.Add(UpdatePolicies.ALL);
          continue;
        }

        var parsed = UpdatePolicies.Parse(raw, out var valid);
        if (!valid) {
          WarnOnce(
            $"Ignoring invalid {UPDATE_POLICY}='{raw}' on '{packageId}' in '{file}'; expected All, Minor, Patch, or None. Using '{UpdatePolicies.ALL}'.");
        }

        policies.Add(parsed);
      }

      return UpdatePolicies.MostRestrictive(policies);
    }

    return UpdatePolicies.ALL;
  }

  private string? ReadNote(IReadOnlyList<(string File, string ElementName)> sources, string packageId) {
    foreach (var (file, elementName) in sources) {
      var slots = _finder.FindMetadata(file, elementName, packageId, UPDATE_NOTE);
      if (slots.Count == 0) {
        continue;
      }

      var notes = new List<string>(slots.Count);
      foreach (var slot in slots) {
        var raw = slot.Value.Trim();
        if (string.IsNullOrEmpty(raw)) {
          continue;
        }

        if (raw.Contains(PROPERTY_OPEN, StringComparison.Ordinal)) {
          WarnOnce($"Ignoring unresolved {UPDATE_NOTE}='{raw}' on '{packageId}' in '{file}'.");
          continue;
        }

        if (!notes.Contains(raw, StringComparer.Ordinal)) {
          notes.Add(raw);
        }
      }

      return notes.Count == 0 ? null : string.Join(" · ", notes);
    }

    return null;
  }

  private int ReadMinAge(IReadOnlyList<(string File, string ElementName)> sources, string packageId) {
    foreach (var (file, elementName) in sources) {
      var slots = _finder.FindMetadata(file, elementName, packageId, UPDATE_MIN_AGE);
      if (slots.Count == 0) {
        continue;
      }

      var maxDays = 0;
      foreach (var slot in slots) {
        var raw = slot.Value.Trim();
        if (raw.Contains(PROPERTY_OPEN, StringComparison.Ordinal)) {
          WarnOnce($"Ignoring unresolved {UPDATE_MIN_AGE}='{raw}' on '{packageId}' in '{file}'; using 0.");
          continue;
        }

        if (!int.TryParse(raw, NumberStyles.None, CultureInfo.InvariantCulture, out var days)) {
          WarnOnce(
            $"Ignoring invalid {UPDATE_MIN_AGE}='{raw}' on '{packageId}' in '{file}'; expected a non-negative integer number of days. Using 0.");
          continue;
        }

        if (days > maxDays) {
          maxDays = days;
        }
      }

      return maxDays;
    }

    return 0;
  }

  private string? ReadGroup(IReadOnlyList<(string File, string ElementName)> sources, string packageId) {
    foreach (var (file, elementName) in sources) {
      var slots = _finder.FindMetadata(file, elementName, packageId, UPDATE_GROUP);
      if (slots.Count == 0) {
        continue;
      }

      string? group = null;
      foreach (var slot in slots) {
        var raw = slot.Value.Trim();
        if (string.IsNullOrEmpty(raw)) {
          continue;
        }

        if (raw.Contains(PROPERTY_OPEN, StringComparison.Ordinal)) {
          WarnOnce($"Ignoring unresolved {UPDATE_GROUP}='{raw}' on '{packageId}' in '{file}'.");
          continue;
        }

        if (group is null) {
          group = raw;
        }
        else if (!string.Equals(group, raw, StringComparison.OrdinalIgnoreCase)) {
          WarnOnce(
            $"Conflicting {UPDATE_GROUP} values ('{group}' and '{raw}') on '{packageId}' in '{file}'; using '{group}'.");
        }
      }

      return group;
    }

    return null;
  }

  private void WarnOnce(string message) {
    if (warn is not null &&
        _warned.Add(message)) {
      warn(message);
    }
  }
}
