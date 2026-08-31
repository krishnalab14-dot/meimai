import React, { useState, useEffect, useMemo } from 'react';
import { 
  Users, 
  Search, 
  Download, 
  Trash2, 
  Mail, 
  Calendar, 
  CheckCircle2, 
  AlertCircle,
  RefreshCw,
  Clock,
  UserCheck
} from 'lucide-react';
import { NewsletterSubscriber } from '../../types';
import { fetchNewsletterSubscribersApi, deleteSubscriberApi } from '../../lib/api';

export const SubscribersTab: React.FC = () => {
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [deletingEmail, setDeletingEmail] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  useEffect(() => {
    loadSubscribers();
  }, []);

  const loadSubscribers = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchNewsletterSubscribersApi();
      setSubscribers(data.subscribers || []);
    } catch (err: any) {
      console.error('Failed to load subscribers:', err);
      setError(err?.message || 'சந்தாதாரர் பட்டியலை ஏற்றுவதில் பிழை ஏற்பட்டது.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleExportCSV = () => {
    if (subscribers.length === 0) return;

    const csvRows = [
      ['Email', 'Subscribed At'],
      ...subscribers.map(s => [s.email, s.subscribedAt || ''])
    ];

    const csvContent = 'data:text/csv;charset=utf-8,' + csvRows.map(e => e.join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `meymai_subscribers_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDeleteConfirm = async () => {
    if (!deletingEmail) return;
    setIsDeleting(true);
    try {
      await deleteSubscriberApi(deletingEmail);
      setActionSuccess(`${deletingEmail} வெற்றிகரமாக நீக்கப்பட்டார்.`);
      await loadSubscribers();
      setDeletingEmail(null);
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err: any) {
      console.error('Failed to delete subscriber:', err);
      setError(err?.message || 'சந்தாதாரரை நீக்குவதில் பிழை ஏற்பட்டது.');
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredSubscribers = useMemo(() => {
    if (!search.trim()) return subscribers;
    const q = search.toLowerCase().trim();
    return subscribers.filter(s => s.email.toLowerCase().includes(q));
  }, [subscribers, search]);

  return (
    <div className="space-y-6">
      {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold font-serif text-stone-900 dark:text-stone-100">
            மின்னஞ்சல் சந்தாதாரர்கள் (Newsletter Subscribers)
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            மெய்மை இதழின் புதிய ஆராய்ச்சிக் கட்டுரைகளைத் தவறாமல் பெற பதிவு செய்த வாசகர்கள்.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadSubscribers}
            className="p-2 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl hover:bg-stone-50 dark:hover:bg-stone-800 transition"
            title="புதுப்பி"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={handleExportCSV}
            disabled={subscribers.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-stone-200 text-white dark:text-stone-900 text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>CSV ஆக ஏற்றுமதி செய்</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {actionSuccess && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}
      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-xl text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Stats and Search bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Total stats card */}
        <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm flex items-center gap-4">
          <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-stone-500">மொத்த வாசகர்கள்</p>
            <h3 className="text-2xl font-bold font-serif text-stone-900 dark:text-stone-100">
              {subscribers.length}
            </h3>
          </div>
        </div>

        {/* Search input */}
        <div className="md:col-span-2 p-3 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl shadow-sm flex items-center">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="மின்னஞ்சல் முகவரி மூலம் தேடுக..."
              className="w-full pl-9 pr-4 py-2 bg-transparent text-xs text-stone-900 dark:text-stone-100 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Subscribers Table */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-850 text-stone-500 dark:text-stone-400 uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">மின்னஞ்சல் முகவரி</th>
                <th className="py-3 px-4">பதிவு செய்த தேதி</th>
                <th className="py-3 px-4 text-center">நிலை</th>
                <th className="py-3 px-4 text-right">செயல்கள்</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-stone-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-amber-600" />
                    <span>சந்தாதாரர்கள் ஏற்றப்படுகிறார்கள்...</span>
                  </td>
                </tr>
              ) : filteredSubscribers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-stone-400">
                    சந்தாதாரர்கள் எதுவும் காணப்படவில்லை.
                  </td>
                </tr>
              ) : (
                filteredSubscribers.map((subscriber, index) => (
                  <tr key={subscriber.email} className="hover:bg-stone-50/60 dark:hover:bg-stone-800/40 transition">
                    <td className="py-3 px-4 text-stone-400 font-mono">
                      {index + 1}
                    </td>
                    <td className="py-3 px-4 font-medium text-stone-900 dark:text-stone-100 flex items-center gap-2">
                      <Mail className="w-4 h-4 text-purple-500 shrink-0" />
                      <span>{subscriber.email}</span>
                    </td>
                    <td className="py-3 px-4 text-stone-500 whitespace-nowrap">
                      {subscriber.subscribedAt ? new Date(subscriber.subscribedAt).toLocaleString('ta-IN') : 'பதிவாகவில்லை'}
                    </td>
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 inline-flex items-center gap-1">
                        <UserCheck className="w-3 h-3" />
                        <span>செயலில் உள்ளது</span>
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => setDeletingEmail(subscriber.email)}
                        className="p-1.5 text-stone-400 hover:text-red-600 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 transition"
                        title="சந்தாவை நீக்கு"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* DELETE CONFIRMATION MODAL */}
      {deletingEmail && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-red-600">
              <div className="p-2.5 bg-red-100 dark:bg-red-950 rounded-xl">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">சந்தாதாரரை நீக்க வேண்டுமா?</h3>
                <p className="text-xs text-stone-500">இந்த மின்னஞ்சல் பட்டியலில் இருந்து அகற்றப்படும்.</p>
              </div>
            </div>

            <div className="p-3 bg-stone-50 dark:bg-stone-800 rounded-xl text-xs font-mono text-stone-700 dark:text-stone-300">
              {deletingEmail}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingEmail(null)}
                className="px-4 py-2 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 text-xs font-bold rounded-xl"
              >
                ரத்து செய்
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteConfirm}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-50"
              >
                {isDeleting ? 'நீக்கப்படுகிறது...' : 'உறுதியாக நீக்கு'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
