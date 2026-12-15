import Swal from 'sweetalert2';
import { translate } from '../i18n';
// `?inline` -> base64, no extra network request
import logoSrc from '../assets/app-logo.webp?inline';

// Thin wrappers around SweetAlert2 so that every popup uses the selected language,
// including the default buttons (which SweetAlert2 would otherwise show as "OK" / "Cancel").

const base = () => ({
  confirmButtonText: translate('common.ok'),
  cancelButtonText: translate('common.cancel')
});

const logoHtml = () =>
  `<img src="${logoSrc}" alt="" draggable="false" class="center-toast-logo" />`;

/**
 * Small centered message that disappears by itself.
 * Success messages show the app logo instead of the green tick.
 * Pass { logo: false } to keep the normal status icon.
 */
export function toast(icon, title, timer = 2000, { logo } = {}) {
  const useLogo = logo ?? icon === 'success';
  const iconOptions = useLogo
    ? {
        icon: 'success', // keeps SweetAlert2's icon slot; its content is replaced by the logo
        iconHtml: logoHtml(),
        showClass: { icon: '' }
      }
    : { icon };

  return Swal.fire({
    toast: true,
    position: 'center',
    ...iconOptions,
    title,
    showConfirmButton: false,
    customClass: useLogo
      ? { popup: 'center-toast center-toast-stack', icon: 'center-toast-logo-icon' }
      : { popup: 'center-toast' },
    timer
  });
}

/** Popup with an OK button. type: 'error' | 'warning' | 'success' | 'info' (success shows the app logo) */
export function alertBox(icon, title, text, extra = {}) {
  if (icon === 'success') {
    const { customClass, ...rest } = extra;
    return Swal.fire({
      ...base(),
      icon: 'success',
      iconHtml: logoHtml(),
      showClass: { icon: '' },
      title,
      text,
      ...rest,
      customClass: { ...(customClass || {}), icon: 'app-logo-modal-icon' }
    });
  }
  return Swal.fire({ ...base(), icon, title, text, ...extra });
}

/** "Are you sure?" popup. Resolves to true when the user confirms. */
export async function confirmDelete({ title, html }) {
  const result = await Swal.fire({
    ...base(),
    title,
    html,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#0f172a',
    cancelButtonColor: '#94a3b8',
    confirmButtonText: translate('common.delete')
  });
  return result.isConfirmed;
}

/** Generic confirmation popup (edit / status change). Resolves to true when the user confirms. */
export async function confirmAction({ title, html, confirmText }) {
  const result = await Swal.fire({
    ...base(),
    title,
    html,
    icon: 'question',
    showCancelButton: true,
    confirmButtonColor: '#0f172a',
    cancelButtonColor: '#94a3b8',
    confirmButtonText: confirmText || translate('common.yes')
  });
  return result.isConfirmed;
}
