import React, { useState, useEffect } from 'react';
import { UiTheme } from '../../types';
import { Pencil, Check, X } from 'lucide-react';

interface EditableSectionProps {
    title: string;
    icon: React.ComponentType<{ className?: string }>;
    value: string;
    onSave: (val: string) => void;
    placeholder: string;
    colorClass?: 'blue' | 'red' | 'default';
    minHeight?: string;
    uiTheme: UiTheme;
    readOnly?: boolean;
}

const EditableSection: React.FC<EditableSectionProps> = ({
    title,
    icon: Icon,
    value,
    onSave,
    placeholder,
    colorClass = 'blue',
    minHeight = 'min-h-[200px]',
    uiTheme,
    readOnly = false,
}) => {
    const [isEditing, setIsEditing] = useState(false);
    const [tempValue, setTempValue] = useState(value);

    useEffect(() => {
        setTempValue(value);
    }, [value]);

    const handleSave = () => {
        onSave(tempValue);
        setIsEditing(false);
    };

    const handleCancel = () => {
        setTempValue(value);
        setIsEditing(false);
    };

    const isRed = colorClass === 'red';
    const isBlue = colorClass === 'blue';

    // Theme logic
    const bgEdit = uiTheme === 'LIGHT' ? 'bg-white' : 'bg-[#2a2a2e]';
    const borderDefault = uiTheme === 'LIGHT' ? 'border-slate-200' : 'border-white/5';
    const textMain = uiTheme === 'LIGHT' ? 'text-slate-900' : 'text-gray-200';
    const textPlaceholder = uiTheme === 'LIGHT' ? 'text-slate-400' : 'text-gray-600';
    const inputBg = uiTheme === 'LIGHT' ? 'bg-slate-50 border-slate-200' : 'bg-black/30 border-white/10';

    if (!readOnly && isEditing) {
        return (
            <div className={`flex-1 flex flex-col rounded-xl p-4 border shadow-lg relative ${minHeight} ${bgEdit} ${isRed ? 'border-red-500/30' : isBlue ? 'border-blue-500/30' : borderDefault}`}>
                <div className={`flex items-center justify-between mb-3 border-b pb-2 ${uiTheme === 'LIGHT' ? 'border-slate-100' : 'border-white/5'}`}>
                    <h3 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${isRed ? 'text-red-500' : isBlue ? 'text-blue-500' : 'text-gray-500'}`}>
                        <Icon className="w-3 h-3" /> {title}
                    </h3>
                    <div className="flex gap-2">
                        <button
                            onClick={handleCancel}
                            className="p-1 hover:bg-gray-500/10 rounded text-gray-400 hover:text-gray-600 dark:hover:text-white transition-colors"
                            title="Cancel"
                            aria-label="Cancel editing"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                        <button
                            onClick={handleSave}
                            className={`p-1 rounded transition-colors ${isRed ? 'hover:bg-red-500/20 text-red-400 hover:text-red-500' : 'hover:bg-blue-500/20 text-blue-400 hover:text-blue-500'}`}
                            title="Save"
                            aria-label="Save changes"
                        >
                            <Check className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </div>
                <textarea
                    className={`flex-1 w-full rounded-lg p-3 text-sm focus:outline-none focus:border-blue-500/50 resize-none font-mono leading-relaxed custom-scrollbar ${inputBg} ${textMain}`}
                    value={tempValue}
                    onChange={(e) => setTempValue(e.target.value)}
                    placeholder={placeholder}
                    autoFocus
                />
            </div>
        );
    }

    // Read Mode Styling
    const bgRead = uiTheme === 'LIGHT'
        ? (isRed ? 'bg-red-50 border-red-200' : isBlue ? 'bg-blue-50 border-blue-200' : 'bg-slate-50 border-slate-200')
        : (isRed ? 'bg-red-950/20 border-red-500/30' : isBlue ? 'bg-blue-950/20 border-blue-500/30' : 'bg-[#2a2a2e] border-white/5');

    const textRead = uiTheme === 'LIGHT'
        ? (isRed ? 'text-red-900' : isBlue ? 'text-blue-900' : 'text-slate-800')
        : (isRed ? 'text-red-100/90' : isBlue ? 'text-blue-100/90' : 'text-gray-300');

    return (
        <div className={`flex-1 flex flex-col rounded-xl p-4 border transition-colors group relative ${minHeight} overflow-hidden ${bgRead}`}>
            <div className={`flex items-center justify-between mb-3 border-b pb-2 ${uiTheme === 'LIGHT' ? 'border-slate-200/50' : 'border-white/5'}`}>
                <h3 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${isRed ? 'text-red-500' : isBlue ? 'text-blue-500' : 'text-gray-500'}`}>
                    <Icon className={`w-3 h-3 ${isRed ? 'text-red-500' : isBlue ? 'text-blue-500' : ''}`} /> {title}
                </h3>
                {!readOnly && (
                    <button
                        onClick={() => setIsEditing(true)}
                        className={`opacity-0 group-hover:opacity-100 transition-all p-1.5 rounded ${isRed ? 'hover:bg-red-500/20 text-red-400' : isBlue ? 'hover:bg-blue-500/20 text-blue-400' : 'hover:bg-gray-500/10 text-gray-400'}`}
                        title="Edit"
                        aria-label={`Edit ${title}`}
                    >
                        <Pencil className="w-3 h-3" />
                    </button>
                )}
            </div>
            <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 relative">
                {value ? (
                    <div className={`text-sm leading-relaxed whitespace-pre-wrap font-sans ${textRead}`}>
                        {value}
                    </div>
                ) : (
                    <div className={`text-sm italic flex items-center justify-center h-full opacity-50 ${textPlaceholder}`}>
                        {placeholder}
                    </div>
                )}
            </div>
        </div>
    );
};

export default EditableSection;
