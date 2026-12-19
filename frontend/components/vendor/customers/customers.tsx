import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { vendorApi } from '../types';
import { Directory } from './directory';
import { Editor } from './editor';
import { CustomerProfile } from './profile';
import { Resource } from './shared';
import type { Profile, WorkspaceProps } from './types';

export function Customers({ data }: WorkspaceProps) {
  const query = useSearchParams();
  const [version, setVersion] = useState(0);
  const mode = query.get('mode');
  const id = query.get('customer');
  if (mode === 'new') return <Editor key="new" data={data} />;
  if (!id) return <Directory data={data} />;
  if (!/^[0-9a-f-]{36}$/i.test(id))
    return <p role="alert">Invalid customer ID.</p>;
  return (
    <Resource<Profile>
      key={id + ':' + version + ':' + mode}
      path={vendorApi(data) + 'customers/' + id}
    >
      {(profile) =>
        mode === 'edit' && !profile.archivedAt ? (
          <Editor data={data} customer={profile} />
        ) : (
          <CustomerProfile
            data={data}
            profile={profile}
            refresh={() => setVersion((v) => v + 1)}
          />
        )
      }
    </Resource>
  );
}
