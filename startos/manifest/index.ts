import { setupManifest } from '@start9labs/start-sdk'
import { bchnSha256, bchnVersion, imageId, mainVolumeId } from '../utils'
import { long, short } from './i18n'

export const manifest = setupManifest({
  // Unchanged from the first release; a dependent declares it by this id.
  id: 'bitcoin-cash',
  title: 'Bitcoin Cash Node',
  // BCHN is MIT-licensed, as is this package.
  license: 'MIT',
  packageRepo: 'https://github.com/AwfulWaffleMining/bitcoin-cash-startos',
  upstreamRepo: 'https://github.com/bitcoin-cash-node/bitcoin-cash-node',
  marketingUrl: 'https://bitcoincashnode.org/',
  donationUrl: null,
  description: { short, long },
  volumes: [mainVolumeId],
  images: {
    [imageId]: {
      source: {
        dockerBuild: {
          buildArgs: {
            BCHN_VERSION: bchnVersion,
            // One checksum per architecture. The Dockerfile selects by
            // TARGETPLATFORM and fails if the matching one is empty.
            BCHN_SHA256_X86_64: bchnSha256.x86_64,
            BCHN_SHA256_AARCH64: bchnSha256.aarch64,
          },
        },
      },
      // BCHN publishes linux-gnu release binaries for these two. No riscv64
      // build exists to install, and this package does not build from source.
      arch: ['x86_64', 'aarch64'],
    },
  },
})
