import { defineConfig } from 'wxt';

// defineConfig gives us autocomplete and type-checking for our config
export default defineConfig({
  manifest: ({ browser }) => ({
    name: 'RestoreMyPlaylist',
    description:
      'Restore greyed-out unavailable songs in your YouTube Music playlists.',

    // Minimal permissions = faster Chrome & Firefox store approval
    permissions: ['storage'],

    action: {
      default_title: 'RestoreMyPlaylist',
    },

    // Only allow our extension to run on YouTube Music (nowhere else!)
    host_permissions: ['https://music.youtube.com/*'],

    // Firefox & Zen require a unique add-on ID for permanent signing & storage
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: 'restoremyplaylist@himanish-g.github.io',
        },
      },
    }),
  }),
});