import React from 'react';
import { ChevronDown } from 'lucide-react';
import { SITE_CONTACTS } from '../../config/site';

/** Contact addresses in a page header. Shows nothing when no contacts are configured. */
export const ContactMenu: React.FC<{ className?: string }> = ({ className = '' }) => {
    if (SITE_CONTACTS.length === 0) return null;
    return (
        <div className={`relative group ${className}`}>
            <button className="text-gray-400 hover:text-gray-100 text-sm font-medium transition-colors flex items-center gap-1">
                Contact
                <ChevronDown className="w-3 h-3" />
            </button>
            <div className="absolute top-full right-0 mt-2 py-2 px-4 bg-[#1c1c1e] border border-white/10 rounded-lg shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible transition-all duration-200 min-w-[280px]">
                {SITE_CONTACTS.map(({ label, email }) => (
                    <a key={email} href={`mailto:${email}`} className="block py-2 text-gray-300 hover:text-white transition-colors">
                        <span className="text-xs text-gray-500 block mb-0.5">{label}</span>
                        <span className="text-sm">{email}</span>
                    </a>
                ))}
            </div>
        </div>
    );
};
