# Build
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY backend/Directory.Build.props backend/
COPY backend/src/Oficina.Domain/*.csproj backend/src/Oficina.Domain/
COPY backend/src/Oficina.Application/*.csproj backend/src/Oficina.Application/
COPY backend/src/Oficina.Infrastructure/*.csproj backend/src/Oficina.Infrastructure/
COPY backend/src/Oficina.API/*.csproj backend/src/Oficina.API/
RUN dotnet restore backend/src/Oficina.API/Oficina.API.csproj
COPY backend/src backend/src
RUN dotnet publish backend/src/Oficina.API/Oficina.API.csproj -c Release -o /app --no-restore /p:UseAppHost=false

# Runtime
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
# curl: container health check. tzdata: "America/Sao_Paulo" for monthly reports. fontconfig: PDF export.
RUN apt-get update && apt-get install -y --no-install-recommends curl tzdata fontconfig && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app .
# Uploaded photos (mounted as a volume in production), writable by the non-root user.
RUN mkdir -p /app/storage && chown $APP_UID /app/storage
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
USER $APP_UID
HEALTHCHECK --interval=15s --timeout=3s --start-period=30s --retries=5 CMD curl -fsS http://localhost:8080/health/ready || exit 1
ENTRYPOINT ["dotnet", "Oficina.API.dll"]
