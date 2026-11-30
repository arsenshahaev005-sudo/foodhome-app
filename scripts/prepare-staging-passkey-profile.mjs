import { create, distributionTarget, get } from './app-store-connect.mjs';

if (process.env.DISTRIBUTION_TARGET !== 'staging' || process.env.DISTRIBUTION_AUDIENCE !== 'internal') {
  throw new Error('Профиль ключей доступа предназначен для внутреннего Staging.');
}

const target = distributionTarget('staging', 'internal');
const [profileName] = target.profileNames;
const bundles = await get('bundleIds', { 'filter[identifier]': target.bundleId, limit: '2' });
const [bundle] = bundles.data;
if (bundles.data.length !== 1 || bundles.links?.next || bundle.type !== 'bundleIds'
    || bundle.attributes.identifier !== 'market.foodhome.app.staging') {
  throw new Error('Apple должна вернуть один точный App ID приложения Staging.');
}

const profiles = await get(`bundleIds/${bundle.id}/profiles`, {
  'fields[profiles]': 'name,profileType,profileState',
  limit: '50',
});
if (profiles.links?.next) throw new Error('Не удалось однозначно определить профили Staging.');
const appStoreProfiles = profiles.data.filter(profile => profile.attributes.profileType === 'IOS_APP_STORE');
const activeProfiles = appStoreProfiles.filter(profile => (
  profile.attributes.name === profileName && profile.attributes.profileState === 'ACTIVE'
));
const capabilities = await get(`bundleIds/${bundle.id}/bundleIdCapabilities`);
const hasDomains = capabilities.data.some(item => item.attributes.capabilityType === 'ASSOCIATED_DOMAINS');
if (activeProfiles.length > 1 || (activeProfiles.length === 1 && !hasDomains)) {
  throw new Error('Состояние профиля и возможности Associated Domains не согласованы.');
}
if (activeProfiles.length === 1) {
  console.log('Профиль ключей доступа для Staging уже активен.');
} else {
  const templates = appStoreProfiles.filter(profile => profile.attributes.name === 'FoodHome Staging AppStore');
  if (templates.length !== 1) throw new Error('Нужен исходный профиль FoodHome Staging AppStore.');
  const certificates = await get(`profiles/${templates[0].id}/certificates`);
  const certificate = certificates.data[0];
  if (certificates.data.length !== 1 || certificates.links?.next || certificate.type !== 'certificates') {
    throw new Error('Нужен один сертификат подписи исходного профиля Staging.');
  }
  const bundleId = { type: 'bundleIds', id: bundle.id };
  if (!hasDomains) {
    await create('bundleIdCapabilities', {
      type: 'bundleIdCapabilities',
      attributes: { capabilityType: 'ASSOCIATED_DOMAINS' },
      relationships: { bundleId: { data: bundleId } },
    });
  }
  await create('profiles', {
    type: 'profiles',
    attributes: { name: profileName, profileType: 'IOS_APP_STORE' },
    relationships: {
      bundleId: { data: bundleId },
      certificates: { data: [{ type: 'certificates', id: certificate.id }] },
    },
  });
  console.log('Подготовлен профиль ключей доступа для Staging.');
}
