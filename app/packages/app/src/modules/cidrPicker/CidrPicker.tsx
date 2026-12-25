import { useApi } from '@backstage/frontend-plugin-api';
import { catalogApiRef } from '@backstage/plugin-catalog-react';
import { FieldExtensionComponentProps } from '@backstage/plugin-scaffolder-react';
import MenuItem from '@material-ui/core/MenuItem';
import TextField from '@material-ui/core/TextField';
import { useEffect, useState } from 'react';

// Set on each platform's catalog entity by the backend's fleet catalog provider.
export const CIDR_ANNOTATION = 'logisticsonline.nl/cidr';

// core itself uses 10.0.0.0/16.
const NETWORKS = Array.from({ length: 20 }, (_, i) => `10.${i + 1}.0.0/16`);

/**
 * Offers the networks that no platform in the catalog uses, the first one preselected. The catalog
 * can lag behind fleet/, so the scaffolder action checks fleet/ again.
 */
export const CidrPicker = ({
  formData,
  onChange,
  required,
  rawErrors,
  schema,
}: FieldExtensionComponentProps<string>) => {
  const catalogApi = useApi(catalogApiRef);
  const [used, setUsed] = useState<string[]>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    catalogApi
      .getEntities({
        filter: { kind: 'Resource', 'spec.type': 'kubernetes-cluster' },
      })
      .then(({ items }) =>
        setUsed(
          items.flatMap(e => e.metadata.annotations?.[CIDR_ANNOTATION] ?? []),
        ),
      )
      .catch(() => {
        setFailed(true);
        setUsed([]);
      });
  }, [catalogApi]);

  const free = used && NETWORKS.filter(network => !used.includes(network));

  useEffect(() => {
    if (free?.length && !free.includes(formData ?? '')) {
      onChange(free[0]);
    }
  }, [free, formData, onChange]);

  return (
    <TextField
      select
      fullWidth
      margin="normal"
      label={schema.title}
      required={required}
      disabled={!free}
      error={!!rawErrors?.length || failed}
      helperText={
        failed
          ? 'The catalog could not be read, so used networks are not left out.'
          : schema.description
      }
      value={free?.includes(formData ?? '') ? formData : ''}
      onChange={event => onChange(event.target.value)}
    >
      {(free ?? []).map(network => (
        <MenuItem key={network} value={network}>
          {network}
        </MenuItem>
      ))}
    </TextField>
  );
};
