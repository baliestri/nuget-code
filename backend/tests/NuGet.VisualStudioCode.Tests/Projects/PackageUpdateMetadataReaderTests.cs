// Copyright (c) Bruno Sales <me@baliestri.dev>. Licensed under the zlib/libpng License.
// See the LICENSE file in the repository root for full license text.

using NuGet.VisualStudioCode.Projects;
using NuGet.VisualStudioCode.TestSupport;

namespace NuGet.VisualStudioCode.Tests.Projects;

public sealed class PackageUpdateMetadataReaderTests {
  [Fact]
  public void Reads_all_four_metadata_from_attributes_and_child_elements() {
    using var directory = new TempDirectory();
    var project = directory.WriteFile("App.csproj",
      """
      <Project>
        <ItemGroup>
          <PackageReference Include="Serilog" Version="3.1.1" UpdatePolicy="Minor" UpdateMinAge="7" UpdateGroup="logging" UpdateNote="Wait for 4.x migration" />
          <PackageReference Include="Polly" Version="8.4.0">
            <UpdatePolicy>None</UpdatePolicy>
            <UpdateMinAge>14</UpdateMinAge>
            <UpdateGroup>resilience</UpdateGroup>
            <UpdateNote>Pinned for audit</UpdateNote>
          </PackageReference>
        </ItemGroup>
      </Project>
      """);
    var warnings = new List<string>();
    var reader = new PackageUpdateMetadataReader(warnings.Add);

    var serilog = reader.Read(project, "Serilog", false);
    var polly = reader.Read(project, "Polly", false);

    Assert.Empty(warnings);
    Assert.Equal(new PackageUpdateMetadata(UpdatePolicies.MINOR, "Wait for 4.x migration", 7, "logging"), serilog);
    Assert.Equal(new PackageUpdateMetadata(UpdatePolicies.NONE, "Pinned for audit", 14, "resilience"), polly);
  }

  [Fact]
  public void Precedence_prefers_project_over_central_over_imported() {
    using var directory = new TempDirectory();
    directory.WriteFile("Directory.Build.props",
      """
      <Project>
        <ItemGroup>
          <PackageReference Include="Alpha" Version="1.0.0" UpdatePolicy="Patch" UpdateMinAge="30" UpdateNote="from-build-props" UpdateGroup="g-build" />
          <PackageReference Include="Beta" Version="1.0.0" UpdatePolicy="Patch" UpdateNote="from-build-props" />
        </ItemGroup>
      </Project>
      """);
    directory.WriteFile("Directory.Packages.props",
      """
      <Project>
        <ItemGroup>
          <PackageVersion Include="Alpha" Version="1.0.0" UpdatePolicy="Minor" UpdateMinAge="14" UpdateNote="from-central" UpdateGroup="g-central" />
          <PackageVersion Include="Gamma" Version="1.0.0" UpdatePolicy="None" UpdateMinAge="7" UpdateNote="central-only" UpdateGroup="g-gamma" />
        </ItemGroup>
      </Project>
      """);
    var project = directory.WriteFile(Path.Combine("App", "App.csproj"),
      """
      <Project>
        <ItemGroup>
          <PackageReference Include="Alpha" UpdatePolicy="All" UpdateMinAge="3" />
          <PackageReference Include="Beta" />
          <PackageReference Include="Gamma" />
        </ItemGroup>
      </Project>
      """);
    var reader = new PackageUpdateMetadataReader();

    var alpha = reader.Read(project, "Alpha", true);
    var beta = reader.Read(project, "Beta", true);
    var gamma = reader.Read(project, "Gamma", true);

    // Alpha: project wins for Policy and MinAge, central wins for Note and Group.
    Assert.Equal(UpdatePolicies.ALL, alpha.Policy);
    Assert.Equal(3, alpha.MinAgeDays);
    Assert.Equal("from-central", alpha.Note);
    Assert.Equal("g-central", alpha.Group);

    // Beta: imported Directory.Build.props wins when absent from project and central.
    Assert.Equal(UpdatePolicies.PATCH, beta.Policy);
    Assert.Equal("from-build-props", beta.Note);

    // Gamma: central PackageVersion wins when absent from project.
    Assert.Equal(UpdatePolicies.NONE, gamma.Policy);
    Assert.Equal(7, gamma.MinAgeDays);
    Assert.Equal("central-only", gamma.Note);
    Assert.Equal("g-gamma", gamma.Group);
  }

  [Fact]
  public void Same_file_disagreement_picks_most_restrictive_policy_and_largest_min_age() {
    using var directory = new TempDirectory();
    var project = directory.WriteFile("App.csproj",
      """
      <Project>
        <ItemGroup Condition="'$(TargetFramework)' == 'net8.0'">
          <PackageReference Include="Alpha" Version="1.0.0" UpdatePolicy="Minor" UpdateMinAge="5" UpdateNote="net8 note" />
        </ItemGroup>
        <ItemGroup Condition="'$(TargetFramework)' == 'net10.0'">
          <PackageReference Include="Alpha" Version="1.0.0" UpdatePolicy="Patch" UpdateMinAge="14" UpdateNote="net10 note" />
        </ItemGroup>
      </Project>
      """);
    var reader = new PackageUpdateMetadataReader();

    var metadata = reader.Read(project, "Alpha", false);

    Assert.Equal(UpdatePolicies.PATCH, metadata.Policy);
    Assert.Equal(14, metadata.MinAgeDays);
    Assert.Equal("net8 note · net10 note", metadata.Note);
  }

  [Fact]
  public void Invalid_and_msbuild_property_values_fall_back_to_default_and_warn_once() {
    using var directory = new TempDirectory();
    var project = directory.WriteFile("App.csproj",
      """
      <Project>
        <ItemGroup>
          <PackageReference Include="Alpha" Version="1.0.0" UpdatePolicy="Unknown" UpdateMinAge="-5" UpdateNote="$(MyNote)" UpdateGroup="$(MyGroup)" />
          <PackageReference Include="Beta" Version="1.0.0" UpdatePolicy="$(MyPolicy)" UpdateMinAge="$(MyAge)" />
        </ItemGroup>
      </Project>
      """);
    var warnings = new List<string>();
    var reader = new PackageUpdateMetadataReader(warnings.Add);

    var alpha = reader.Read(project, "Alpha", false);
    var beta = reader.Read(project, "Beta", false);

    Assert.Equal(PackageUpdateMetadata.Default, alpha);
    Assert.Equal(PackageUpdateMetadata.Default, beta);
    Assert.Equal(6, warnings.Count);
  }
}
