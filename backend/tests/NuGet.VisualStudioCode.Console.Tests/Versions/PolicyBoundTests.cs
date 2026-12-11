// Copyright (c) Bruno Sales <me@baliestri.dev>. Licensed under the zlib/libpng License.
// See the LICENSE file in the repository root for full license text.

using NuGet.VisualStudioCode.Console.Channel;
using NuGet.VisualStudioCode.Console.Versions;

namespace NuGet.VisualStudioCode.Console.Tests.Versions;

public sealed class PolicyBoundTests {
  [Fact]
  public void From_maps_policies_to_version_bounds() {
    Assert.Equal(VersionBound.None, PolicyBound.From(null));
    Assert.Equal(VersionBound.None, PolicyBound.From("all"));
    Assert.Equal(VersionBound.Minor, PolicyBound.From("Minor"));
    Assert.Equal(VersionBound.Patch, PolicyBound.From("patch"));
    Assert.True(PolicyBound.IsNone("None"));
    Assert.False(PolicyBound.IsNone("all"));
  }

  [Fact]
  public void Stricter_keeps_the_tighter_bound() {
    Assert.Equal(VersionBound.Patch, PolicyBound.Stricter(VersionBound.Minor, VersionBound.Patch));
    Assert.Equal(VersionBound.Minor, PolicyBound.Stricter(VersionBound.None, VersionBound.Minor));
    Assert.Equal(VersionBound.Patch, PolicyBound.Stricter(VersionBound.Patch, VersionBound.None));
  }

  [Fact]
  public void Candidate_honors_policy_min_age_and_ignore_override() {
    Assert.True(PackageVersion.TryParse("1.2.0", out var current));
    var latest = new Wire.PackageLatest(
      "Serilog",
      [new Wire.FeedVersion("nuget.org", "2.0.0")],
      [
        new Wire.LineVersion("nuget.org", "1", "1.5.0"),
        new Wire.LineVersion("nuget.org", "1", "1.4.0", 7),
        new Wire.LineVersion("nuget.org", "1.2", "1.2.3")
      ]
    );

    Assert.Null(PolicyBound.Candidate(latest, current, "none", 0, false));
    Assert.Equal("2.0.0", PolicyBound.Candidate(latest, current, "none", 0, true)?.Text);
    Assert.Equal("1.5.0", PolicyBound.Candidate(latest, current, "minor", 0, false)?.Text);
    Assert.Equal("1.4.0", PolicyBound.Candidate(latest, current, "minor", 7, false)?.Text);
    Assert.Equal("1.2.3", PolicyBound.Candidate(latest, current, "patch", 0, false)?.Text);
    Assert.Equal("2.0.0", PolicyBound.Candidate(latest, current, "all", 0, false)?.Text);
  }
}
