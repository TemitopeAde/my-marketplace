import type { appInstances } from '@wix/app-management';

export type GetAppInstance = typeof appInstances.getAppInstance;

/** The site's name and public URL for an email's header and links; blanks when they can't be read. */
export async function emailSite(getAppInstance?: GetAppInstance): Promise<{ name: string; url: string }> {
  if (!getAppInstance) return { name: '', url: '' };
  try {
    const { site } = await getAppInstance();
    return { name: site?.siteDisplayName?.trim() ?? '', url: (site?.url ?? '').trim().replace(/\/+$/, '') };
  } catch (error) {
    console.warn('[email] Unable to read the site name and URL', error);
    return { name: '', url: '' };
  }
}
