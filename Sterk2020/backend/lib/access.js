function getAccessStatus(user) {
  if (!user) return 'guest';
  if (user.status === 'blocked') return 'blocked';

  if (
    user.status !== 'active' ||
    !user.charter_accepted_at ||
    !user.charter_version
  ) {
    return 'pending_charter';
  }

  return 'active';
}

function canPublish(user) {
  return getAccessStatus(user) === 'active';
}

function accessError(user) {
  const status = getAccessStatus(user);

  if (status === 'guest') {
    return {
      status: 403,
      code: 'AUTH_REQUIRED',
      error: 'Для этого действия необходимо войти в аккаунт.'
    };
  }

  if (status === 'pending_charter') {
    return {
      status: 403,
      code: 'CHARTER_REQUIRED',
      error: 'Для размещения объявлений необходимо принять Устав.'
    };
  }

  if (status === 'blocked') {
    return {
      status: 403,
      code: 'ACCOUNT_BLOCKED',
      error: 'Доступ к аккаунту ограничен.'
    };
  }

  return null;
}

module.exports = {
  getAccessStatus,
  canPublish,
  accessError
};
