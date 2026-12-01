import { create, distributionTarget, get } from './app-store-connect.mjs';

const name = process.env.DISTRIBUTION_TARGET;
const target = distributionTarget(name, process.env.DISTRIBUTION_AUDIENCE);
const [profileName] = target.profileNames;
const templateName = name === 'staging' ? 'FoodHome Staging AppStore' : process.env.APP_PROFILE_TEMPLATE_NAME;
if (!templateName || templateName === profileName) {
  throw new Error('Ожидается имя исходного профиля App Store для ' + target.bundleId + '.');
}
const templates = await get('profiles', {
  'filter[name]': templateName,
  'filter[profileType]': 'IOS_APP_STORE',
  'fields[profiles]': 'name,profileType,bundleId',
  include: 'bundleId',
  'fields[bundleIds]': 'identifier',
  limit: '2',
});
const [template] = templates.data;
const related = template?.relationships?.bundleId?.data;
const bundle = templates.included?.find(item => item.type === 'bundleIds' && item.id === related?.id);
if (templates.data.length !== 1 || templates.links?.next || template.type !== 'profiles' || !template.id
    || template.attributes?.name !== templateName || template.attributes.profileType !== 'IOS_APP_STORE'
    || related?.type !== 'bundleIds' || bundle?.attributes?.identifier !== target.bundleId) {
  throw new Error('Нужен один исходный профиль «' + templateName + '» для ' + target.bundleId + '.');
}

const profiles = await get(`bundleIds/${bundle.id}/profiles`, {
  'fields[profiles]': 'name,profileType,profileState',
  limit: '50',
});
if (profiles.links?.next) throw new Error('Не удалось однозначно определить профили приложения.');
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
  console.log('Профиль ключей доступа уже активен.');
} else {
  const certificates = await get(`profiles/${template.id}/certificates`);
  const certificate = certificates.data[0];
  if (certificates.data.length !== 1 || certificates.links?.next || certificate.type !== 'certificates') {
    throw new Error('Нужен один сертификат подписи исходного профиля.');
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
  console.log('Подготовлен профиль ключей доступа.');
}
