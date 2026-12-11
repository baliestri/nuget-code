// Copyright (c) Bruno Sales <me@baliestri.dev>. Licensed under the zlib/libpng License.
// See the LICENSE file in the repository root for full license text.

using NuGet.Versioning;
using NuGet.VisualStudioCode.Feeds;
using NuGet.VisualStudioCode.Projects;

namespace NuGet.VisualStudioCode.Tests.Feeds;

public sealed class VersionLineTests {
  [Theory]
  [InlineData(UpdatePolicies.ALL, "2.3.4", "*")]
  [InlineData(UpdatePolicies.MINOR, "2.3.4", "2")]
  [InlineData(UpdatePolicies.PATCH, "2.3.4", "2.3")]
  [InlineData(UpdatePolicies.NONE, "2.3.4", null)]
  public void KeyOf_maps_policy_and_version_to_expected_line(string policy, string version, string? expected)
    => Assert.Equal(expected, VersionLine.KeyOf(policy, NuGetVersion.Parse(version)));

  [Theory]
  [InlineData("*", "9.9.9", true)]
  [InlineData("2", "2.9.0", true)]
  [InlineData("2", "3.0.0", false)]
  [InlineData("2.3", "2.3.9", true)]
  [InlineData("2.3", "2.4.0", false)]
  [InlineData("2.3", "3.3.0", false)]
  public void Contains_matches_major_and_minor_lines(string line, string candidate, bool expected)
    => Assert.Equal(expected, VersionLine.Contains(line, NuGetVersion.Parse(candidate)));

  [Fact]
  public void TimedVersion_enforces_min_age_and_treats_missing_or_sentinel_dates_as_eligible() {
    var now = new DateTimeOffset(2026, 6, 15, 12, 0, 0, TimeSpan.Zero);
    var oldEnough = new TimedVersion(NuGetVersion.Parse("1.1.0"), now - TimeSpan.FromDays(7));
    var tooNew = new TimedVersion(NuGetVersion.Parse("1.2.0"), now - TimeSpan.FromDays(3));
    var unknownDate = new TimedVersion(NuGetVersion.Parse("1.3.0"), null);
    var sentinelDate =
      new TimedVersion(NuGetVersion.Parse("1.4.0"), new DateTimeOffset(1900, 1, 1, 0, 0, 0, TimeSpan.Zero));

    Assert.True(oldEnough.IsEligible(now, 7));
    Assert.False(tooNew.IsEligible(now, 7));
    Assert.True(tooNew.IsEligible(now, 0));
    Assert.True(unknownDate.IsEligible(now, 7));
    Assert.True(sentinelDate.IsEligible(now, 7));
  }
}
