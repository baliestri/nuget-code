// Copyright (c) Bruno Sales <me@baliestri.dev>. Licensed under the zlib/libpng License.
// See the LICENSE file in the repository root for full license text.

namespace NuGet.VisualStudioCode.Protocol;

internal sealed record InstalledPackage(
  string Id,
  string? RequestedVersion,
  string? ResolvedVersion,
  IReadOnlyList<string> Frameworks,
  bool Implicit,
  bool Restored,
  VersionOrigin? Origin,
  string? UpdatePolicy = null,
  string? UpdateNote = null,
  int? UpdateMinAge = null,
  string? UpdateGroup = null
);
