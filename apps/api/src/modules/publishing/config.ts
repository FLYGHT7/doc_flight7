export interface PublishingConfig {
  appId: string;
  installationId: string;
  privateKeyFile: string;
  repository: string;
  branch: string;
  publicOrigin: string;
}

export function publishingConfig(env: NodeJS.ProcessEnv): PublishingConfig | null {
  const appId = env.GITHUB_APP_ID;
  const installationId = env.GITHUB_APP_INSTALLATION_ID;
  const privateKeyFile = env.GITHUB_APP_PRIVATE_KEY_FILE;
  const repository = env.GITHUB_REPOSITORY;
  const branch = "main";
  if (!appId || !/^\d+$/.test(appId) || !installationId || !/^\d+$/.test(installationId)
      || !privateKeyFile || !repository || !/^[\w.-]+\/[\w.-]+$/.test(repository)) {
    return null;
  }

  try {
    const origin = new URL(env.SITE_ORIGIN ?? "");
    if (origin.protocol !== "https:" || origin.origin !== env.SITE_ORIGIN) return null;
    return { appId, installationId, privateKeyFile, repository, branch, publicOrigin: origin.origin };
  } catch {
    return null;
  }
}
