import React from 'react';
import { Helmet } from 'react-helmet-async';

interface LegalPageProps {
  type: 'privacy' | 'terms';
}

export const LegalPage: React.FC<LegalPageProps> = ({ type }) => {
  const isPrivacy = type === 'privacy';
  const title = isPrivacy ? 'தனியுரிமைக் கொள்கை | மெய்மை' : 'சேவை விதிமுறைகள் | மெய்மை';
  const description = isPrivacy
    ? 'மெய்மை இணையதளத்தில் வசூல் செய்யப்படும் தகவல்கள், பயன்படுத்தப்படும் விதங்கள் மற்றும் உங்கள் உரிமைகள்.'
    : 'மெய்மை தளத்தை பயன்படுத்துவதற்கான விதிகள் மற்றும் உங்களின் பொறுப்புகள்.';

  return (
    <>
      <Helmet>
        <html lang="ta" />
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta name="robots" content="index,follow" />
        <link rel="canonical" href={`${window.location.origin}${isPrivacy ? '/privacy-policy' : '/terms-of-service'}`} />
      </Helmet>
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <article className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 sm:p-10 shadow-sm">
          {isPrivacy ? (
            <>
              <h1 className="text-3xl sm:text-4xl font-bold font-serif mb-6">தனியுரிமைக் கொள்கை</h1>
              <p className="text-sm text-stone-500 mb-8">புதுப்பிக்கப்பட்ட நாள்: 14 டிசம்பர் 2026</p>

              <section className="space-y-4 text-stone-700 dark:text-stone-300 leading-8">
                <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100">நாங்கள் சேகரிக்கும் தகவல்கள்</h2>
                <p>நீங்கள் மின்னஞ்சல் சந்தா படிவத்தில் வழங்கும் மின்னஞ்சல் முகவரி, தளத்தின் தொழில்நுட்ப பதிவுகள் மற்றும் கட்டுரைகளில் நீங்கள் வழங்கும் பார்வை/விருப்பங்கள் போன்ற சிக்கலற்ற பயன்பாட்டுத் தகவல்கள் சேகரிக்கப்படலாம்.</p>

                <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100">தகவல்களைப் பயன்படுத்தும் விதம்</h2>
                <p>சந்தா செய்திகளை அனுப்புதல், தளத்தைப் பாதுகாத்தல், கட்டுரைகளின் செயல்பாட்டை அளவீடு செய்தல் மற்றும் அனுபவத்தை மேம்படுத்துதல் ஆகிய நோக்கங்களுக்காக மட்டுமே தகவல்கள் பயன்படுத்தப்படும்.</p>

                <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100">குக்கீகளும் சேவைகளும்</h2>
                <p>நிர்வாக அமர்வுகள், பாதுகாப்பான உள்நுழைவு மற்றும் விருப்பங்களைக் நினைவில் வைத்தல் ஆகியவற்றுக்குத் தேவையான குக்கீகளும் சேவைகளும் பயன்படுத்தப்படலாம். மூன்றாம் தரப்பு சேவைகளுக்கு அவற்றின் தனியுரிமைக் கொள்கைகள் பொருந்தும்.</p>

                <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100">தரவு பாதுகாப்பு மற்றும் பாதுகாக்கும் காலம்</h2>
                <p>தகவல்களைப் பாதுகாப்பாகப் பாதுகாக்க நியாயமான தொழில்நுட்ப மற்றும் நிர்வாக நடவடிக்கைகள் மேற்கொள்ளப்படும். தேவைக்கேற்ப தரவு வழங்கப்படாமல் வைத்திருப்போம் அல்லது தேவைப்படும் போது நீக்கப்படும்.</p>

                <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100">உங்கள் உரிமைகள்</h2>
                <p>உங்களின் மின்னஞ்சல் சந்தாவை நிறுத்தலாம் அல்லது சேமிக்கப்பட்ட உங்கள் தகவலை நீக்குமாறு கோரலாம். தொடர்புக்கு தளத்தின் நிர்வாக மின்னஞ்சலைப் பயன்படுத்தவும்.</p>
              </section>
            </>
          ) : (
            <>
              <h1 className="text-3xl sm:text-4xl font-bold font-serif mb-6">சேவை விதிமுறைகள்</h1>
              <p className="text-sm text-stone-500 mb-8">புதுப்பிக்கப்பட்ட நாள்: 14 டிசம்பர் 2026</p>

              <section className="space-y-4 text-stone-700 dark:text-stone-300 leading-8">
                <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100">பயன்பாட்டுத் தகுதி</h2>
                <p>மெய்மை தளத்தைப் பயன்படுத்தினால் இந்த விதிமுறைகளை ஏற்றுக்கொள்கிறீர்கள். சட்டத்துக்கு எதிரான அல்லது தளத்தைச் சிதைக்கும் செயல்களில் ஈடுபடக்கூடாது.</p>

                <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100">உள்ளடக்கப் பயன்பாடு</h2>
                <p>கட்டுரைகள் மற்றும் ஆராய்ச்சித் தகவல்கள் கல்வி/பொதுப் பயன்பாட்டுக்காக வழங்கப்படுகின்றன. கட்டுரைகளைத் திரும்பப் பதிப்பிக்கும்போது மூலத்தைக் குறிப்பிடவும். நீதி, மருத்துவ அல்லது நிதி முடிவுகளுக்குப் பயன்படுத்தும் முன் தொடர்புடைய வல்லுநரின் ஆலோசனை பெறவும்.</p>

                <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100">துல்லியம் மற்றும் பொறுப்பு</h2>
                <p>எழுதப்பட்ட தகவல்களின் துல்லியத்திற்கான முயற்சி மேற்கொள்ளப்பட்டாலும், எல்லா தகவல்களுக்கும் முழுமையான சான்று/நிலைத்தன்மை உத்தரவாதம் வழங்கப்படாது. தளத்தைப் பயன்படுத்துவதால் ஏற்படும் முடிவுகளுக்குப் பயனரே பொறுப்பு.</p>

                <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100">அறிவுசார் சொத்து</h2>
                <p>மெய்மை அச்சு/அமைப்பு, சின்னம் மற்றும் அதன் தனிப்பட்ட உள்ளடக்க உரிமைகள் தொடர்புடைய உரிமையாளர்களுக்கு சொந்தமானது. வெளிப்படையாக அனுமதி இல்லாமல் வணிகரீதியாகப் பயன்படுத்தக்கூடாது.</p>

                <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100">சேவையின் மாற்றம் அல்லது நிறுத்தம்</h2>
                <p>காப்புப்பிரதி, பாதுகாப்பு, நடைமுறைச் சீரமைப்பு அல்லது சட்டக் காரணங்களுக்காக சேவை அல்லது உள்ளடக்கம் மாற்றப்படலாம் அல்லது நிறுத்தப்படலாம்.</p>
              </section>
            </>
          )}
        </article>
      </main>
    </>
  );
};
