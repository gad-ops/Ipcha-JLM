import { postgresAdapter } from '@payloadcms/db-postgres'
import { nodemailerAdapter } from '@payloadcms/email-nodemailer'
import { resendAdapter } from '@payloadcms/email-resend'
import { vercelBlobStorage } from '@payloadcms/storage-vercel-blob'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { he } from '@payloadcms/translations/languages/he'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Users } from './collections/Users'
import { Media } from './collections/Media'
import { Workshops } from './collections/Workshops'
import { ContentLibraryItems } from './collections/ContentLibraryItems'
import { WhatsHappeningHere } from './collections/WhatsHappeningHere'
import { MapLocations } from './collections/MapLocations'
import { ContactSubmissions } from './collections/ContactSubmissions'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

// Email delivery (contact form leads, password resets).
// 1. Gmail SMTP — enabled when GMAIL_USER + GMAIL_APP_PASSWORD are set (App Password, not the account password).
// 2. Resend — enabled when RESEND_API_KEY is set (requires a verified domain).
// Otherwise Payload falls back to logging emails to the console.
// Strip invisible bidi/whitespace chars that sneak in when copying from a Hebrew UI.
const clean = (v?: string) => (v || '').replace(/[\s\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
const gmailUser = clean(process.env.GMAIL_USER)
const gmailPass = clean(process.env.GMAIL_APP_PASSWORD)

const emailAdapter =
  gmailUser && gmailPass
    ? nodemailerAdapter({
        defaultFromAddress: gmailUser,
        defaultFromName: 'איפכא',
        transportOptions: {
          host: 'smtp.gmail.com',
          port: 465,
          secure: true,
          auth: {
            user: gmailUser,
            pass: gmailPass,
          },
        },
      })
    : process.env.RESEND_API_KEY
      ? resendAdapter({
          apiKey: process.env.RESEND_API_KEY,
          defaultFromAddress: process.env.RESEND_FROM || 'noreply@ipcha.org.il',
          defaultFromName: 'איפכא',
        })
      : undefined

// Origins Payload may trust when building absolute links (e.g. the password-reset link).
// Without this, Payload 3 refuses to use the request's Host header and the link comes out as "http:///...".
const trustedHosts = [
  'www.ipcha.org.il',
  'ipcha.org.il',
  process.env.VERCEL_PROJECT_PRODUCTION_URL,
  process.env.VERCEL_BRANCH_URL,
  process.env.VERCEL_URL,
].filter(Boolean) as string[]
// Both schemes, in case the request URL reaches Payload as http behind Vercel's proxy.
const trustedOrigins = [
  'http://localhost:3000',
  ...trustedHosts.flatMap((host) => [`https://${host}`, `http://${host}`]),
]

export default buildConfig({
  cors: trustedOrigins,
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
    components: {
      graphics: {
        Logo: '/components/admin/Logo#Logo',
        Icon: '/components/admin/Icon#Icon',
      },
      header: [
        '/components/admin/ViewSiteLink#ViewSiteLink',
        '/components/admin/AdminTheme#AdminTheme',
      ],
    },
    meta: {
      icons: [
        {
          type: 'image/svg+xml',
          url: '/favicon.svg',
        },
      ],
    },
  },
  routes: {
    admin: '/admin-dashboard',
  },
  i18n: {
    supportedLanguages: { he },
    fallbackLanguage: 'he',
  },
  collections: [
    Users,
    Media,
    Workshops,
    ContentLibraryItems,
    WhatsHappeningHere,
    MapLocations,
    ContactSubmissions,
  ],
  editor: lexicalEditor(),
  email: emailAdapter,
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: process.env.DATABASE_URL || '',
    },
  }),
  sharp,
  plugins: [
    // Vercel Blob storage for uploaded media.
    // Only enabled once BLOB_READ_WRITE_TOKEN is set — falls back to local disk storage in dev otherwise.
    ...(process.env.BLOB_READ_WRITE_TOKEN
      ? [
          vercelBlobStorage({
            collections: {
              media: true,
            },
            token: process.env.BLOB_READ_WRITE_TOKEN,
          }),
        ]
      : []),
  ],
})
