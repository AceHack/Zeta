# Zeta Orleans silo. Multi-stage: SDK builds, runtime ships.
#
# The build context is THIS directory only -- the repo root's Directory.Build.props
# is deliberately not in scope, and full-ai-cluster/orleans-silo/Directory.Build.props
# stops inheritance so the local build and the image build are the same build.
FROM mcr.microsoft.com/dotnet/sdk:11.0-resolute@sha256:d50f6bd1a60bcc7a16eb0ea542e5663a7ddba5308a35f106c53e5c4465873831 AS build
WORKDIR /src

# Restore first so the layer caches on the project file alone.
COPY Directory.Build.props Directory.Packages.props Zeta.Orleans.Silo.csproj packages.lock.json ./
# --locked-mode refuses the restore unless every package matches the sha512
# contentHash committed in packages.lock.json, so the image is built from the same
# bytes the local build resolved. Regenerate with a plain `dotnet restore` in this
# directory after any version change and commit the lock; see docs/NUGET-LOCK-FILES.md.
RUN dotnet restore Zeta.Orleans.Silo.csproj --locked-mode

COPY . .
RUN dotnet publish Zeta.Orleans.Silo.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/runtime:11.0-resolute@sha256:1799541dc189be2b0f17890bfa9900572769342657518de4d0fc2ceba36e76c1 AS runtime
WORKDIR /app
COPY --from=build /app .

# Non-root. The runtime image ships the `app` user (uid 1654).
USER app

#  11111 silo-to-silo   30000 client gateway   8080 dashboard
EXPOSE 11111 30000 8080

ENTRYPOINT ["dotnet", "Zeta.Orleans.Silo.dll"]
