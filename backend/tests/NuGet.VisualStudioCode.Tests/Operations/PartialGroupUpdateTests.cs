// Copyright (c) Bruno Sales <me@baliestri.dev>. Licensed under the zlib/libpng License.
// See the LICENSE file in the repository root for full license text.

using NuGet.VisualStudioCode.Operations;
using NuGet.VisualStudioCode.Projects;
using NuGet.VisualStudioCode.Protocol;
using NuGet.VisualStudioCode.TestSupport;

namespace NuGet.VisualStudioCode.Tests.Operations;

public sealed class PartialGroupUpdateTests {
  [Fact]
  public void Updating_only_part_of_an_update_group_emits_partialGroupUpdate_warning() {
    using var directory = new TempDirectory();
    var projectPath = directory.WriteFile("App.csproj",
      """
      <Project>
        <ItemGroup>
          <PackageReference Include="xunit.core" Version="2.8.0" UpdateGroup="xunit" />
          <PackageReference Include="xunit.runner.visualstudio" Version="2.8.0" UpdateGroup="xunit" />
        </ItemGroup>
      </Project>
      """);
    var project = new EvaluatedProject(
      new ProjectInfo("App", projectPath, ["net10.0"], false, null),
      [
        new DeclaredPackage("xunit.core", "2.8.0", ["net10.0"], false, false),
        new DeclaredPackage("xunit.runner.visualstudio", "2.8.0", ["net10.0"], false, false)
      ],
      Path.Combine(directory.Path, "obj", "project.assets.json")
    );
    var planner = new PackageChangePlanner([project], new ProjectFileSet());

    var partial = planner.Plan([new PackageChange(PackageChangeKinds.UPDATE, "xunit.core", "2.9.0", [projectPath])]);
    var full = planner.Plan([
      new PackageChange(PackageChangeKinds.UPDATE, "xunit.core", "2.9.0", [projectPath]),
      new PackageChange(PackageChangeKinds.UPDATE, "xunit.runner.visualstudio", "2.9.0", [projectPath])
    ]);

    var warning = Assert.Single(partial.Warnings,
      item => string.Equals(item.Kind, PlanWarningKinds.PARTIAL_GROUP_UPDATE, StringComparison.Ordinal));
    Assert.Equal("xunit.core", warning.PackageId);
    Assert.Equal("xunit", warning.Detail);
    Assert.Equal(["xunit.runner.visualstudio"], warning.Packages);
    Assert.DoesNotContain(full.Warnings,
      item => string.Equals(item.Kind, PlanWarningKinds.PARTIAL_GROUP_UPDATE, StringComparison.Ordinal));
  }
}
