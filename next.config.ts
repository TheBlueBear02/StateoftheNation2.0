import type { NextConfig } from 'next'

/**
 * Expose existing Vite-style public env names to the client bundle.
 * No edit password is mapped here. PIPELINE_EDIT_SECRET stays server-only and is
 * checked in API routes (pipelineSession.ts), so it never reaches the client bundle.
 */
const nextConfig: NextConfig = {
  // Allow phone / LAN access to Next.js dev HMR and assets.
  allowedDevOrigins: ['192.168.1.25'],
  env: {
    NEXT_PUBLIC_SUPABASE_URL:
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      process.env.SUPABASE_URL ||
      '',
    NEXT_PUBLIC_SUPABASE_ANON_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      '',
    NEXT_PUBLIC_SITE_URL:
      process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.supabase.co',
      },
      {
        protocol: 'https',
        hostname: 'upload.wikimedia.org',
      },
    ],
  },
  serverExternalPackages: ['@supabase/supabase-js'],
}

export default nextConfig
