// @ts-check
import { defineConfig, envField } from 'astro/config';
import wix from '@wix/astro';
import react from "@astrojs/react";
import wixHostingAdapter from "@wix/astro-wix-hosting-adapter";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  output: "server",
  adapter: wixHostingAdapter(),
  integrations: [wix(), react()],
  env: {
    schema: {
      LIFECYCLE_SHEETS_WEBHOOK_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
      LIFECYCLE_SHEETS_WEBHOOK_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      WIX_PRO_PLAN_ID: envField.string({ context: 'server', access: 'secret', optional: true }),
      WIX_BUSINESS_PLAN_ID: envField.string({ context: 'server', access: 'secret', optional: true }),
      // 32 random bytes, base64. Encrypts each site owner's Stripe keys at rest (src/lib/stripe-server.ts).
      STRIPE_KEY_ENCRYPTION_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
  image: { domains: ["static.wixstatic.com"] },
  security: { checkOrigin: false },
  devToolbar: { enabled: false },
  vite: { plugins: [tailwindcss()] , server: {
    cors: true,
  }},

});
