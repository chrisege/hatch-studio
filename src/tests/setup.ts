/**
 * @file Installs browser globals in the Bun test runner before React integration tests execute.
 */

import { GlobalRegistrator } from '@happy-dom/global-registrator'

GlobalRegistrator.register({ url: 'http://localhost/' })
