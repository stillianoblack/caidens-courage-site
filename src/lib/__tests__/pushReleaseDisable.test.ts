import fs from 'fs';
import path from 'path';
import { getWebPushPublicKey } from '../pushSubscriptionService';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('December 19 push release disable', () => {
  const originalFlag = process.env.REACT_APP_PUSH_NOTIFICATIONS_ENABLED;
  const originalKey = process.env.REACT_APP_WEB_PUSH_PUBLIC_KEY;

  afterEach(() => {
    if (originalFlag === undefined) delete process.env.REACT_APP_PUSH_NOTIFICATIONS_ENABLED;
    else process.env.REACT_APP_PUSH_NOTIFICATIONS_ENABLED = originalFlag;
    if (originalKey === undefined) delete process.env.REACT_APP_WEB_PUSH_PUBLIC_KEY;
    else process.env.REACT_APP_WEB_PUSH_PUBLIC_KEY = originalKey;
  });

  test('client push stays disabled unless the release flag is explicitly true', () => {
    process.env.REACT_APP_WEB_PUSH_PUBLIC_KEY = 'test-public-key';
    delete process.env.REACT_APP_PUSH_NOTIFICATIONS_ENABLED;
    expect(getWebPushPublicKey()).toBeNull();

    process.env.REACT_APP_PUSH_NOTIFICATIONS_ENABLED = 'true';
    expect(getWebPushPublicKey()).toBe('test-public-key');
  });

  test('server push endpoints fail closed unless PUSH_NOTIFICATIONS_ENABLED is true', () => {
    for (const file of [
      'netlify/functions/save-push-subscription.js',
      'netlify/functions/send-push.js',
      'netlify/functions/notify-parent-push.js',
    ]) {
      expect(read(file)).toContain('pushNotificationsEnabled');
    }
    expect(read('netlify/functions/_lib/pushReleaseGate.js')).toContain('PUSH_NOTIFICATIONS_ENABLED');
    expect(read('netlify/functions/_lib/pushSender.js')).toContain('PUSH_NOTIFICATIONS_ENABLED');
    expect(read('src/lib/parentPushNotify.ts')).toContain("REACT_APP_PUSH_NOTIFICATIONS_ENABLED !== 'true'");
  });
});
