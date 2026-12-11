// Copyright (c) Bruno Sales <me@baliestri.dev>. Licensed under the zlib/libpng License.
// See the LICENSE file in the repository root for full license text.

namespace NuGet.VisualStudioCode.Protocol;

internal sealed record PackageLatest(
  string Id,
  IReadOnlyList<FeedVersion> Versions,
  IReadOnlyList<LineVersion>? Lines = null
);
