FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
# Restore first, so changing code does not download all packages again.
COPY Directory.Build.props ./
COPY src/RealEstate.Api/RealEstate.Api.csproj src/RealEstate.Api/
RUN dotnet restore src/RealEstate.Api
COPY src ./src
RUN dotnet publish src/RealEstate.Api --no-restore -c Release -o /app

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app .
# The image comes with this user, so the API does not run as root. It listens on 8080.
USER $APP_UID
ENTRYPOINT ["dotnet", "RealEstate.Api.dll"]
