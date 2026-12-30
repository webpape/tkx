public static void MapApiEndpoints(IEndpointRouteBuilder app)
{
    app.MapGet("/api/orders", () => Results.Ok()).RequireAuthorization();
    app.MapGet("/api/orders/{id}", (string id) => Results.Ok()).RequireAuthorization();
    app.MapPost("/api/orders", () => Results.Ok()).RequireAuthorization();
    app.MapPatch("/api/orders/{id}", (string id) => Results.Ok()).RequireAuthorization();
    app.MapDelete("/api/orders/{id}", (string id) => Results.Ok()).RequireAuthorization();
    app.MapGet("/api/customers", () => Results.Ok()).RequireAuthorization();
    app.MapGet("/api/customers/{id}", (string id) => Results.Ok()).RequireAuthorization();
    app.MapPost("/api/customers", () => Results.Ok()).RequireAuthorization();
    app.MapGet("/api/orders/{id}/items", (string id) => Results.Ok()).RequireAuthorization();
    app.MapPost("/api/orders/{id}/items", (string id) => Results.Ok()).RequireAuthorization();
}
