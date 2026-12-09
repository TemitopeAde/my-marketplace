import type { APIRoute } from 'astro';
import { auth } from '@wix/essentials';
import { members } from '@wix/members';
import { COLLECTIONS, HttpError, assertMemberActive, cleanText, currentMember, elevatedInsert, handleError, json, patchFields, readJson, apiError, serverTranslator } from '../../lib/server';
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
    if (invalid) return apiError(400, invalid);

    const access = await getSellerAccess(member.id);
    if (access.status === 'APPROVED') throw new HttpError(409, 'api.alreadyApproved');
    if (access.status === 'PENDING') throw new HttpError(409, 'api.applicationInReview');

    const email = await elevatedGetMember(member.id, { fieldsets: ['FULL'] }).then((full) => full.loginEmail ?? '').catch(() => '');
    const now = new Date();
    const fields = { ...input, memberName: member.name, email, status: 'PENDING', feedback: '', submittedAt: now, reviewedAt: null };
    const existing = await getVendorApplication(member.id);
    if (existing) await patchFields(COLLECTIONS.vendorApplications, existing._id, fields);
    else await elevatedInsert(COLLECTIONS.vendorApplications, { memberId: member.id, ...fields });

    runInBackground('Email site owner about seller application', async () => {
      const { t } = await serverTranslator(), name = { name: input.businessName };
      await emailSiteOwner({
        kind: 'VENDOR_APPLICATION',
        subject: t(existing ? 'ownerEmail.subjectUpdated' : 'ownerEmail.subjectNew', name),
        heading: t(existing ? 'ownerEmail.headingUpdated' : 'ownerEmail.headingNew', name),
        rows: [
          [t('ownerEmail.business'), input.businessName], [t('common.member'), member.name], [t('ownerEmail.email'), email], [t('apply.phone'), input.phone],
          [t('sell.city'), input.city], [t('ownerEmail.website'), input.website], [t('ownerEmail.whatTheySell'), input.about],
          [t('ownerEmail.nextStep'), t('ownerEmail.nextStepValue')],
        ],
      });
    });

    return json(await getSellerAccess(member.id), existing ? 200 : 201);
  } catch (error) { return handleError(error); }
};
