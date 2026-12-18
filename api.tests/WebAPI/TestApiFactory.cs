using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;

namespace TravelPlanner.Api.Tests.WebAPI;

internal abstract class TestApiFactory : WebApplicationFactory<Program>
{
    protected virtual string JwtKey { get; } = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));

    protected override IHost CreateHost(IHostBuilder builder)
    {
        // Program reads these settings before ConfigureAppConfiguration runs.
        builder.ConfigureHostConfiguration(config => config.AddInMemoryCollection(new Dictionary<string, string?>
        {
            [HostDefaults.EnvironmentKey] = "Testing",
            ["ConnectionStrings:DefaultConnection"] = "Host=localhost;Database=travelplanner_test",
            ["Jwt:Key"] = JwtKey,
            ["Jwt:Issuer"] = "TravelPlanner.Api.Tests",
            ["Jwt:Audience"] = "TravelPlanner.Web.Tests"
        }));
        return base.CreateHost(builder);
    }
}
