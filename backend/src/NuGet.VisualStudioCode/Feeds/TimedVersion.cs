// Copyright (c) Bruno Sales <me@baliestri.dev>. Licensed under the zlib/libpng License.
// See the LICENSE file in the repository root for full license text.

using NuGet.Versioning;

namespace NuGet.VisualStudioCode.Feeds;

internal readonly record struct TimedVersion(NuGetVersion Version, DateTimeOffset? Published) {
  public bool IsEligible(DateTimeOffset now, int minAgeDays) {
    if (minAgeDays <= 0 ||
        Published is null ||
        Published.Value.Year <= 1900) {
      return true;
    }

    return Published.Value <= now - TimeSpan.FromDays(minAgeDays);
  }
}
