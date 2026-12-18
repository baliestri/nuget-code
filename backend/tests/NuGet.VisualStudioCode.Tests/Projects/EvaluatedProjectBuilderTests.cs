// Copyright (c) Bruno Sales <me@baliestri.dev>. Licensed under the zlib/libpng License.
// See the LICENSE file in the repository root for full license text.

using NuGet.Frameworks;
using NuGet.ProjectModel;
using NuGet.VisualStudioCode.Projects;

namespace NuGet.VisualStudioCode.Tests.Projects;

public sealed class EvaluatedProjectBuilderTests {
  [Fact]
  public void Build_uses_the_project_file_name_instead_of_the_package_spec_name() {
    var projectPath = Path.Combine(Path.GetTempPath(), "repo", "App.Host", "App.Host.csproj");
    var spec = new PackageSpec([new TargetFrameworkInformation { FrameworkName = NuGetFramework.Parse("net10.0") }]) {
      Name = "Custom.Assembly.Name",
      RestoreMetadata = new ProjectRestoreMetadata {
        ProjectPath = projectPath,
        OutputPath = Path.Combine(Path.GetTempPath(), "repo", "App.Host", "obj")
      }
    };

    var evaluated = EvaluatedProjectBuilder.Build(spec);

    Assert.Equal("App.Host", evaluated.Info.Name);
    Assert.Equal(projectPath, evaluated.Info.Path);
  }
}
