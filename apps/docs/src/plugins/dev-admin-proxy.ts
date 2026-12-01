import type { Plugin } from '@docusaurus/types';
import type {} from 'webpack-dev-server';

export default function devAdminProxy(): Plugin {
  return {
    name: 'flight7-dev-admin-proxy',
    configureWebpack(config, isServer) {
      if (isServer || config.mode !== 'development') return;

      return {
        devServer: {
          proxy: [{
            context: ['/admin', '/api'],
            target: 'http://127.0.0.1:5173',
            ws: true,
          }],
        },
      };
    },
  };
}
