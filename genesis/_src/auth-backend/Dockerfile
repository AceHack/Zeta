# Project Genesis OAuth broker — multi-stage build.
FROM mcr.microsoft.com/dotnet/sdk:11.0-resolute@sha256:d50f6bd1a60bcc7a16eb0ea542e5663a7ddba5308a35f106c53e5c4465873831 AS build
WORKDIR /src
COPY GenesisAuth.csproj Directory.Build.props packages.lock.json ./
# --locked-mode: restore is refused unless the resolved graph matches packages.lock.json.
# This project currently declares no PackageReference, so the committed lock is an empty
# net10.0 graph -- what it enforces is that it STAYS empty: add a package without
# regenerating the lock and the image build fails instead of silently pulling bytes.
RUN dotnet restore GenesisAuth.csproj --locked-mode
COPY . .
RUN dotnet publish GenesisAuth.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:11.0-resolute@sha256:7307feb1b08419ff3d001b9f0280fbc090f5ec31f8de3caddac5b460e9e284a9 AS runtime
WORKDIR /app
COPY --from=build /app ./
# Kestrel listens on 8080 inside the container; map it at your ingress.
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
ENTRYPOINT ["dotnet", "GenesisAuth.dll"]
