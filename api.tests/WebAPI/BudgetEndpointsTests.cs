using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Tests.Fakes;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;
using Xunit;

namespace TravelPlanner.Api.Tests.WebAPI;

public sealed class BudgetEndpointsTests
{
    [Fact]
    public async Task Budget_endpoints_require_authentication()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/budgets")).StatusCode);
        foreach (var request in TripRequests(Guid.NewGuid(), Guid.NewGuid()))
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.SendAsync(request)).StatusCode);
    }

    [Fact]
    public async Task Every_change_answers_with_the_whole_budget()
    {
        using var factory = new ApiFactory();
        using var client = await factory.SignedInClientAsync();
        var trip = await CreateTripAsync(client);

        var planned = await OkAsync(client.PutAsJsonAsync($"/api/trips/{trip}/budget", new { plannedKm = 800 }));
        Assert.Equal((800m, 0m), (planned.PlannedKm, planned.TotalKm));
        await OkAsync(client.PostAsJsonAsync($"/api/trips/{trip}/expenses", new { category = "accommodation", amountKm = 240 }));
        var added = await OkAsync(client.PostAsJsonAsync(
            $"/api/trips/{trip}/expenses", new { category = "food", amountKm = 112.4, description = "Ćevapi", dayNumber = 2 }));
        Assert.Equal(352.40m, added.TotalKm);
        var food = added.Expenses.Single(expense => expense.Category == "food");
        Assert.Equal((112.40m, "Ćevapi", 2), (food.AmountKm, food.Description, food.DayNumber));

        var changed = await OkAsync(client.PutAsJsonAsync(
            $"/api/trips/{trip}/expenses/{food.Id}", new { category = "transport", amountKm = 60 }));
        Assert.Equal((300m, 60m), (changed.TotalKm, changed.ByCategory.Single(category => category.Category == "transport").AmountKm));

        var removed = await OkAsync(client.DeleteAsync($"/api/trips/{trip}/expenses/{food.Id}"));
        Assert.Equal((240m, 1), (removed.TotalKm, removed.Expenses.Count));
        // Not Equal on the records: they hold lists, which compare by reference.
        Assert.Equal(JsonSerializer.Serialize(removed), JsonSerializer.Serialize(await OkAsync(client.GetAsync($"/api/trips/{trip}/budget"))));

        var overview = Assert.Single((await client.GetFromJsonAsync<TripBudgetSummaryResponse[]>("/api/budgets"))!);
        Assert.Equal((trip, "Hercegovina", 2, 800m, 240m), (overview.TripId, overview.Title, overview.Travelers, overview.PlannedKm, overview.TotalKm));
        Assert.Equal(removed.ByCategory, overview.ByCategory);
    }

    [Fact]
    public async Task Another_users_budget_looks_like_an_unknown_trip()
    {
        using var factory = new ApiFactory();
        using var owner = await factory.SignedInClientAsync("owner@example.com");
        using var stranger = await factory.SignedInClientAsync("stranger@example.com");
        var trip = await CreateTripAsync(owner);
        var expense = Assert.Single((await OkAsync(owner.PostAsJsonAsync($"/api/trips/{trip}/expenses", Expense()))).Expenses).Id;

        foreach (var request in TripRequests(trip, expense))
        {
            var response = await stranger.SendAsync(request);
            Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
            // Without a code, as for any unknown trip: a code would tell that the expense or the trip exists.
            Assert.False((await ReadJsonAsync(response)).TryGetProperty("code", out _));
        }

        Assert.Empty((await stranger.GetFromJsonAsync<TripBudgetSummaryResponse[]>("/api/budgets"))!);
        var kept = await OkAsync(owner.GetAsync($"/api/trips/{trip}/budget"));
        Assert.Equal((10m, null), (kept.TotalKm, kept.PlannedKm));
    }

    [Theory]
    [InlineData("")]
    [InlineData("{}")]
    [InlineData("""{"category":"food","amountKm":"abc"}""")]
    [InlineData("""{"category":"food","amountKm":1e40}""")]
    [InlineData("""{"category":"food","amountKm":0}""")]
    [InlineData("""{"category":"food","amountKm":12.345}""")]
    [InlineData("""{"category":"taxi","amountKm":10}""")]
    [InlineData("""{"category":1,"amountKm":10}""")]
    [InlineData("""{"category":"food","amountKm":10,"dayNumber":1.5}""")]
    public async Task An_invalid_expense_is_a_bad_request(string body)
    {
        using var factory = new ApiFactory();
        using var client = await factory.SignedInClientAsync();
        var trip = await CreateTripAsync(client);
        var kept = Assert.Single((await OkAsync(client.PostAsJsonAsync($"/api/trips/{trip}/expenses", Expense()))).Expenses);

        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsync($"/api/trips/{trip}/expenses", Json(body))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsync($"/api/trips/{trip}/expenses/{kept.Id}", Json(body))).StatusCode);

        Assert.Equal(kept, Assert.Single((await OkAsync(client.GetAsync($"/api/trips/{trip}/budget"))).Expenses));
    }

    [Theory]
    [InlineData("")]
    [InlineData("""{"plannedKm":"abc"}""")]
    [InlineData("""{"plannedKm":0}""")]
    [InlineData("""{"plannedKm":1000000.01}""")]
    public async Task An_invalid_plan_is_a_bad_request(string body)
    {
        using var factory = new ApiFactory();
        using var client = await factory.SignedInClientAsync();
        var trip = await CreateTripAsync(client);

        Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsync($"/api/trips/{trip}/budget", Json(body))).StatusCode);
    }

    [Fact]
    public async Task A_missing_expense_a_missing_day_and_a_full_trip_are_told_by_their_codes()
    {
        using var factory = new ApiFactory();
        using var client = await factory.SignedInClientAsync();
        var trip = await CreateTripAsync(client);

        await IsRefusedAsync(HttpStatusCode.NotFound, "expense-not-found",
            client.PutAsJsonAsync($"/api/trips/{trip}/expenses/{Guid.NewGuid()}", Expense()));
        await IsRefusedAsync(HttpStatusCode.NotFound, "expense-not-found",
            client.DeleteAsync($"/api/trips/{trip}/expenses/{Guid.NewGuid()}"));

        var kept = Assert.Single((await OkAsync(client.PostAsJsonAsync($"/api/trips/{trip}/expenses", Expense()))).Expenses).Id;
        var onDayFour = new { category = "food", amountKm = 10, dayNumber = 4 };
        await IsRefusedAsync(HttpStatusCode.NotFound, "day-not-found", client.PostAsJsonAsync($"/api/trips/{trip}/expenses", onDayFour));
        await IsRefusedAsync(HttpStatusCode.NotFound, "day-not-found", client.PutAsJsonAsync($"/api/trips/{trip}/expenses/{kept}", onDayFour));

        await factory.FillAsync(trip);
        await IsRefusedAsync(HttpStatusCode.Conflict, "expense-limit", client.PostAsJsonAsync($"/api/trips/{trip}/expenses", Expense()));
    }

    /// <summary>One valid request per route of a single trip.</summary>
    private static HttpRequestMessage[] TripRequests(Guid trip, Guid expense) =>
    [
        new(HttpMethod.Get, $"/api/trips/{trip}/budget"),
        new(HttpMethod.Put, $"/api/trips/{trip}/budget") { Content = JsonContent.Create(new { plannedKm = 5 }) },
        new(HttpMethod.Post, $"/api/trips/{trip}/expenses") { Content = JsonContent.Create(Expense()) },
        new(HttpMethod.Put, $"/api/trips/{trip}/expenses/{expense}") { Content = JsonContent.Create(Expense()) },
        new(HttpMethod.Delete, $"/api/trips/{trip}/expenses/{expense}"),
    ];

    private static object Expense() => new { category = "food", amountKm = 10 };

    private static async Task<Guid> CreateTripAsync(HttpClient client)
    {
        var response = await client.PostAsJsonAsync("/api/trips", new { title = "Hercegovina", dayCount = 3, travelers = 2 });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<TripDetailsResponse>())!.Id;
    }

    private static async Task<TripBudgetResponse> OkAsync(Task<HttpResponseMessage> request)
    {
        var response = await request;
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<TripBudgetResponse>())!;
    }

    private static async Task IsRefusedAsync(HttpStatusCode status, string code, Task<HttpResponseMessage> request)
    {
        var response = await request;
        Assert.Equal(status, response.StatusCode);
        var body = await ReadJsonAsync(response);
        Assert.Equal(code, body.GetProperty("code").GetString());
        Assert.False(string.IsNullOrWhiteSpace(body.GetProperty("message").GetString()));
    }

    private static StringContent Json(string body) => new(body, Encoding.UTF8, "application/json");

    private static Task<JsonElement> ReadJsonAsync(HttpResponseMessage response) => response.Content.ReadFromJsonAsync<JsonElement>();

    private sealed class ApiFactory : TestApiFactory
    {
        private readonly InMemoryUsers users = new();
        private readonly InMemoryTripRepository trips = new();
        private readonly InMemoryExpenseRepository expenses;

        public ApiFactory() => expenses = new InMemoryExpenseRepository(trips);

        /// <summary>Puts as many expenses on the trip as it may have.</summary>
        public async Task FillAsync(Guid trip)
        {
            for (var added = trips.Stored(trip).Expenses.Count; added < Api.Domain.Entities.Expense.MaxPerTrip; added++)
                await expenses.AddAsync(Api.Domain.Entities.Expense.Create(trip, ExpenseCategory.Food, 1m, null, DateTimeOffset.UtcNow), default);
        }

        public async Task<HttpClient> SignedInClientAsync(string email = "budget@example.com")
        {
            var client = CreateClient();
            var response = await client.PostAsJsonAsync("/api/auth/register", new { email, password = "password123", displayName = "Budget" });
            var token = (await response.Content.ReadFromJsonAsync<AuthResponse>())!.AccessToken;
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
            return client;
        }

        protected override void ConfigureWebHost(IWebHostBuilder builder) => builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IUserRepository>();
            services.RemoveAll<ITripRepository>();
            services.RemoveAll<IExpenseRepository>();
            services.AddSingleton<IUserRepository>(users);
            services.AddSingleton<ITripRepository>(trips);
            services.AddSingleton<IExpenseRepository>(expenses);
        });
    }
}
