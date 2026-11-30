using Microsoft.Extensions.DependencyInjection;
using System.Net;
using System.Net.Http.Json;
using NTC.Tests.Infrastructure;
namespace NTC.Tests.Integration;
public sealed class RefreshSessionLifetimeTests
{
    [Fact]
    public async Task Remember_me_session_lives_thirty_days_and_rotation_never_extends_it()
    {
        using var f = new ApiFactory(); await f.InitializeAsync();
        var (client, session) = await f.LoginAsync(rememberMe: true); using var signedIn = client;
        using var publicClient = f.CreateClient();
        var refreshExpiry = session.GetProperty("refreshExpiresAt").GetDateTimeOffset();
        Assert.InRange(refreshExpiry - f.Clock.GetUtcNow(), TimeSpan.FromDays(29), TimeSpan.FromDays(31));
        // The access token stays short-lived even for a long-lived refresh session.
        var accessExpiry = session.GetProperty("expiredAt").GetDateTimeOffset();
        Assert.InRange(accessExpiry - f.Clock.GetUtcNow(), TimeSpan.FromMinutes(14), TimeSpan.FromMinutes(16));
        var token = session.GetProperty("refreshToken").GetString();
        f.Clock.Advance(TimeSpan.FromDays(2));
        var next = await ApiFactory.Data(await publicClient.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = token }));
        // Rotation inherits the original absolute expiry: it is never extended.
        Assert.Equal(refreshExpiry, next.GetProperty("refreshExpiresAt").GetDateTimeOffset());
        var replacement = next.GetProperty("refreshToken").GetString();
        Assert.NotEqual(token, replacement);
        // Replaying the rotated-out token is rejected.
        Assert.Equal(HttpStatusCode.Unauthorized, (await publicClient.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = token })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await publicClient.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = replacement })).StatusCode);
    }
    [Fact]
    public async Task Default_session_lives_seven_days_when_remember_me_is_off()
    {
        using var f = new ApiFactory(); await f.InitializeAsync();
        var (_, session) = await f.LoginAsync(rememberMe: false);
        var refreshExpiry = session.GetProperty("refreshExpiresAt").GetDateTimeOffset();
        Assert.InRange(refreshExpiry - f.Clock.GetUtcNow(), TimeSpan.FromDays(6), TimeSpan.FromDays(8));
    }
    [Fact]
    public async Task Expired_session_cannot_be_refreshed_even_if_unrevoked()
    {
        using var f = new ApiFactory(); await f.InitializeAsync();
        var (_, session) = await f.LoginAsync(rememberMe: false);
        var token = session.GetProperty("refreshToken").GetString();
        f.Clock.Advance(TimeSpan.FromDays(8)); // past the 7-day lifetime
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await f.CreateClient().PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = token })).StatusCode);
    }
    [Fact]
    public async Task Maintenance_prune_keeps_the_active_session_and_refresh_still_works()
    {
        using var f = new ApiFactory(); await f.InitializeAsync();
        var (client, session) = await f.LoginAsync(rememberMe: true); using var signedIn = client;
        using var publicClient = f.CreateClient();
        var next = await ApiFactory.Data(await publicClient.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = session.GetProperty("refreshToken").GetString() }));
        f.Clock.Advance(TimeSpan.FromDays(2));
        using var scope = f.Services.CreateScope();
        var job = scope.ServiceProvider.GetRequiredService<NTC.Contract.Services.Interface.IBackgroundMaintenanceService>();
        await job.PruneIdentityStateAsync();
        // Two days in, the 30-day session is still active and refreshable.
        Assert.True((await publicClient.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = next.GetProperty("refreshToken").GetString() })).IsSuccessStatusCode);
    }
}
