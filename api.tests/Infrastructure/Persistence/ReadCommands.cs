using System.Data.Common;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace TravelPlanner.Api.Tests.Infrastructure.Persistence;

/// <summary>The queries that a context has sent, so that a test can count them.</summary>
internal sealed class ReadCommands : DbCommandInterceptor
{
    public List<string> Sql { get; } = [];

    public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(DbCommand command,
        CommandEventData eventData, InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
    {
        Sql.Add(command.CommandText);
        return ValueTask.FromResult(result);
    }
}
