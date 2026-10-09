namespace TravelPlanner.Infrastructure.Providers;

public interface IOpenMeteoRequestGate
{
    Task<T> RunAsync<T>(Func<CancellationToken, Task<T>> action, CancellationToken cancellationToken);
}

public sealed class OpenMeteoRequestGate(OpenMeteoOptions options) : IOpenMeteoRequestGate, IDisposable
{
    private readonly SemaphoreSlim semaphore = new(options.MaxConcurrency, options.MaxConcurrency);

    public async Task<T> RunAsync<T>(Func<CancellationToken, Task<T>> action, CancellationToken cancellationToken)
    {
        await semaphore.WaitAsync(cancellationToken);
        try { return await action(cancellationToken); }
        finally { semaphore.Release(); }
    }

    public void Dispose() => semaphore.Dispose();
}
