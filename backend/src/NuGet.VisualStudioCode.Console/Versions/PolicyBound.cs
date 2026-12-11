// Copyright (c) Bruno Sales <me@baliestri.dev>. Licensed under the zlib/libpng License.
// See the LICENSE file in the repository root for full license text.

using System.Globalization;
using NuGet.VisualStudioCode.Console.Channel;

namespace NuGet.VisualStudioCode.Console.Versions;

/// <summary>
///   Maps <c>UpdatePolicy</c> values to <see cref="VersionBound" /> and resolves update candidates from
///   <c>packages/updates</c> responses.
/// </summary>
internal static class PolicyBound {
  private const string MINOR = "minor";
  private const string PATCH = "patch";
  private const string NONE = "none";

  /// <summary>
  ///   Converts an <c>UpdatePolicy</c> string into a <see cref="VersionBound" />.
  ///   Note the name clash: <see cref="VersionBound.None" /> means "no upper bound" (<c>UpdatePolicy="All"</c>),
  ///   whereas <c>UpdatePolicy="None"</c> means "skip updates" and must be checked via <see cref="IsNone" />.
  /// </summary>
  public static VersionBound From(string? policy)
    => policy?.ToLowerInvariant() switch {
      MINOR => VersionBound.Minor,
      PATCH => VersionBound.Patch,
      var _ => VersionBound.None
    };

  public static bool IsNone(string? policy)
    => string.Equals(policy, NONE, StringComparison.OrdinalIgnoreCase);

  public static VersionBound Stricter(VersionBound left, VersionBound right)
    => Rank(left) >= Rank(right) ? left : right;

  private static string LineKey(VersionBound bound, PackageVersion current)
    => bound switch {
      VersionBound.Minor => current.Major.ToString(CultureInfo.InvariantCulture),
      VersionBound.Patch =>
        $"{current.Major.ToString(CultureInfo.InvariantCulture)}.{current.Minor.ToString(CultureInfo.InvariantCulture)}",
      var _ => "*"
    };

  /// <summary>
  ///   Picks the newest eligible version from <paramref name="latest" /> for a package with the given
  ///   <paramref name="policy" /> and <paramref name="minAgeDays" />.
  /// </summary>
  public static PackageVersion? Candidate(Wire.PackageLatest latest, PackageVersion current, string? policy,
    int minAgeDays, bool ignorePolicy) {
    if (ignorePolicy) {
      return Newest(Wire.OrEmpty(latest.Versions).Select(item => item.Version));
    }

    if (IsNone(policy)) {
      return null;
    }

    var bound = From(policy);
    if (bound == VersionBound.None &&
        minAgeDays <= 0) {
      return Newest(Wire.OrEmpty(latest.Versions).Select(item => item.Version));
    }

    var line = LineKey(bound, current);
    return Newest(Wire.OrEmpty(latest.Lines)
      .Where(entry => string.Equals(entry.Line, line, StringComparison.Ordinal) &&
                      (entry.MinAge ?? 0) == minAgeDays)
      .Select(entry => entry.Version));
  }

  private static PackageVersion? Newest(IEnumerable<string> versions) {
    PackageVersion? best = null;
    foreach (var text in versions)
      if (PackageVersion.TryParse(text, out var parsed) &&
          (best is null || parsed.IsNewerThan(best))) {
        best = parsed;
      }

    return best;
  }

  private static int Rank(VersionBound bound)
    => bound switch {
      VersionBound.Patch => 2,
      VersionBound.Minor => 1,
      var _ => 0
    };
}
