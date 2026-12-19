'use client';
import { Button } from '@/components/ui/button';
export function InviteEntry({ code }: { code: string }) {
  function start(path: string) {
    sessionStorage.setItem('vendor-invitation', code);
    location.assign(path);
  }
  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold tracking-tight">
        Connect to your tiffin service
      </h1>
      <p className="text-slate-600">
        Confirm this vendor code with your provider. You can review it on your
        customer dashboard before sending a request.
      </p>
      <code className="block rounded-xl bg-teal-50 p-4 text-xl tracking-wider text-primary">
        {code}
      </code>
      <Button
        className="w-full"
        onClick={() => start('/register?role=customer')}
      >
        Create customer account
      </Button>
      <Button
        className="w-full"
        variant="outline"
        onClick={() => start('/customer')}
      >
        Continue with existing account
      </Button>
    </div>
  );
}
