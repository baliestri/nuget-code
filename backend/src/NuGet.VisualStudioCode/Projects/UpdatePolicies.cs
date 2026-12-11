// Copyright (c) Bruno Sales <me@baliestri.dev>. Licensed under the zlib/libpng License.
// See the LICENSE file in the repository root for full license text.

namespace NuGet.VisualStudioCode.Projects;

internal static class UpdatePolicies {
  public const string ALL = "all";
  public const string MINOR = "minor";
  public const string PATCH = "patch";
  public const string NONE = "none";

  public static string Parse(string? text, out bool valid) {
    var trimmed = text?.Trim();
    if (string.IsNullOrEmpty(trimmed)) {
      valid = false;
      return ALL;
    }

    if (string.Equals(trimmed, ALL, StringComparison.OrdinalIgnoreCase)) {
      valid = true;
      return ALL;
    }

    if (string.Equals(trimmed, MINOR, StringComparison.OrdinalIgnoreCase)) {
      valid = true;
      return MINOR;
    }

    if (string.Equals(trimmed, PATCH, StringComparison.OrdinalIgnoreCase)) {
      valid = true;
      return PATCH;
    }

    if (string.Equals(trimmed, NONE, StringComparison.OrdinalIgnoreCase)) {
      valid = true;
      return NONE;
    }

    valid = false;
    return ALL;
  }

  public static string MostRestrictive(IEnumerable<string> policies) {
    var best = ALL;
    var bestRank = Rank(best);
    foreach (var policy in policies) {
      var rank = Rank(policy);
      if (rank > bestRank) {
        best = policy;
        bestRank = rank;
      }
    }

    return best;
  }

  private static int Rank(string policy)
    => policy switch {
      NONE => 3,
      PATCH => 2,
      MINOR => 1,
      var _ => 0
    };
}
