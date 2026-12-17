import React from 'react';
import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Button } from '../components/ui/Button';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-canvas text-ink p-6 text-center">
      <div className="w-16 h-16 rounded-2xl bg-elevated border border-line text-ink flex items-center justify-center mb-4">
        <Compass className="w-8 h-8" />
      </div>
      <h1 className="text-4xl font-display font-extrabold text-ink">404</h1>
      <p className="text-sm text-muted mt-2 max-w-sm">
        ขออภัย ไม่พบกระดานหรือหน้าที่คุณกำลังค้นหา
      </p>
      <Link to="/" className="mt-6">
        <Button>กลับสู่หน้าแรก</Button>
      </Link>
    </div>
  );
};
