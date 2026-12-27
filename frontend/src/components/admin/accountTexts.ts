import type { AccountKind, OrganisationType } from '../../api/adminApi';
import type { MessageKey } from '../../i18n/I18nProvider';

type Text = 'title' | 'subtitle' | 'add' | 'addFirst' | 'organisation' | 'allOrganisations' | 'empty' | 'needOrganisation';

/** Coordinators work in an NGO, institution staff in an orphanage or boarding school. Everything else is the same. */
export const ACCOUNT_TEXTS: Record<AccountKind, Record<Text, MessageKey>> = {
  coordinators: {
    title: 'admin.coordinators',
    subtitle: 'admin.coordinatorsText',
    add: 'admin.addCoordinator',
    addFirst: 'admin.addFirstCoordinator',
    organisation: 'organisationType.NGO',
    allOrganisations: 'admin.allNgos',
    empty: 'admin.noCoordinators',
    needOrganisation: 'admin.needNgo',
  },
  staff: {
    title: 'admin.staff',
    subtitle: 'admin.staffText',
    add: 'admin.addStaff',
    addFirst: 'admin.addFirstStaff',
    organisation: 'admin.institution',
    allOrganisations: 'admin.allInstitutions',
    empty: 'admin.noStaff',
    needOrganisation: 'admin.needInstitution',
  },
};

/** Who works in an organisation of this type. */
export const accountKind = (type: OrganisationType): AccountKind => (type === 'NGO' ? 'coordinators' : 'staff');
