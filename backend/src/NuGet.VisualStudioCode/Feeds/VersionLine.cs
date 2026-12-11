// Copyright (c) Bruno Sales <me@baliestri.dev>. Licensed under the zlib/libpng License.
// See the LICENSE file in the repository root for full license text.

using System.Globalization;
using NuGet.Versioning;
using NuGet.VisualStudioCode.Projects;

namespace NuGet.VisualStudioCode.Feeds;

internal static class VersionLine {
  public const string ANY = "*";

  public static string? KeyOf(string policy, NuGetVersion current)
    => policy switch {
      UpdatePolicies.ALL => ANY,
      UpdatePolicies.MINOR => current.Major.ToString(CultureInfo.InvariantCulture),
      UpdatePolicies.PATCH =>
        $"{current.Major.ToString(CultureInfo.InvariantCulture)}.{current.Minor.ToString(CultureInfo.InvariantCulture)}",
      var _ => null
    };

  public static bool Contains(string line, NuGetVersion version) {
    if (string.Equals(line, ANY, StringComparison.Ordinal)) {
      return true;
    }

    var dot = line.IndexOf('.', StringComparison.Ordinal);
    if (dot < 0) {
      return int.TryParse(line, NumberStyles.None, CultureInfo.InvariantCulture, out var major) &&
             version.Major == major;
    }

    return int.TryParse(line.AsSpan(0, dot), NumberStyles.None, CultureInfo.InvariantCulture, out var maj) &&
           int.TryParse(line.AsSpan(dot + 1), NumberStyles.None, CultureInfo.InvariantCulture, out var min) &&
           version.Major == maj &&
           version.Minor == min;
  }
}
