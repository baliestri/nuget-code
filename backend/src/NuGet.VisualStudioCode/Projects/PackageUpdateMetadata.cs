// Copyright (c) Bruno Sales <me@baliestri.dev>. Licensed under the zlib/libpng License.
// See the LICENSE file in the repository root for full license text.

namespace NuGet.VisualStudioCode.Projects;

internal sealed record PackageUpdateMetadata(
  string Policy,
  string? Note,
  int MinAgeDays,
  string? Group
) {
  public readonly static PackageUpdateMetadata Default = new(UpdatePolicies.ALL, null, 0, null);
}
