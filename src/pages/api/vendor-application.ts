import type { APIRoute } from 'astro';
import { auth } from '@wix/essentials';
import { members } from '@wix/members';
import { COLLECTIONS, HttpError, assertMemberActive, cleanText, currentMember, elevatedInsert, handleError, json, patchFields, readJson } from '../../lib/server';
import { getSellerAccess, getVendorApplication } from '../../lib/vendor-server';
import { VENDOR_LIMITS, validateVendorApplication, type VendorApplicationInput } from '../../lib/vendor';
import { emailSiteOwner } from '../../lib/owner-email-server';
import { runInBackground } from '../../backend/run-in-background';

const elevatedGetMember = auth.elevate(members.getMember);

/** The signed-in member's seller access: whether they must apply, their status and the admin's feedback. */
export const GET: APIRoute = async () => {
  try {
    const member = await currentMember();
    return json(await getSellerAccess(member.id));
  } catch (error) { return handleError(error); }
};

/**
 * Submits the member's seller application, or resubmits a rejected one. The site owner is
 * emailed in the background, so a mail problem never blocks the application.
 */
export const POST: APIRoute = async ({ request }) => {
  try {
    const member = await currentMember(); await assertMemberActive(member.id);
    const body = await readJson<VendorApplicationInput>(request);
    const input: VendorApplicationInput = {
      businessName: cleanText(body.businessName, VENDOR_LIMITS.businessName), phone: cleanText(body.phone, VENDOR_LIMITS.phone),
      city: cleanText(body.city, VENDOR_LIMITS.city), website: cleanText(body.website, VENDOR_LIMITS.website), about: cleanText(body.about, VENDOR_LIMITS.about),
    };
    const invalid = validateVendorApplication(input);
    if (invalid) return json({ error: invalid }, 400);

    const access = await getSellerAccess(member.id);
    if (access.status === 'APPROVED') throw new HttpError(409, 'You are already approved to sell');
    if (access.status === 'PENDING') throw new HttpError(409, 'Your application is already being reviewed');

    const email = await elevatedGetMember(member.id, { fieldsets: ['FULL'] }).then((full) => full.loginEmail ?? '').catch(() => '');
    const now = new Date();
    const fields = { ...input, memberName: member.name, email, status: 'PENDING', feedback: '', submittedAt: now, reviewedAt: null };
    const existing = await getVendorApplication(member.id);
    if (existing) await patchFields(COLLECTIONS.vendorApplications, existing._id, fields);
    else await elevatedInsert(COLLECTIONS.vendorApplications, { memberId: member.id, ...fields });

    runInBackground('Email site owner about seller application', () => emailSiteOwner({
      kind: 'VENDOR_APPLICATION',
      subject: `${existing ? 'Updated' : 'New'} seller application: ${input.businessName}`,
      heading: existing ? `${input.businessName} resubmitted their seller application` : `${input.businessName} applied to become a seller`,
      rows: [
        ['Business', input.businessName], ['Member', member.name], ['Email', email], ['Phone', input.phone],
        ['City', input.city], ['Website', input.website], ['What they sell', input.about],
        ['Next step', 'Approve or reject it in your site dashboard: Marketplace → Seller applications.'],
      ],
    }));

    return json(await getSellerAccess(member.id), existing ? 200 : 201);
  } catch (error) { return handleError(error); }
};
