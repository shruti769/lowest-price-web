import { Link } from 'react-router-dom';
import { Bike, MapPin, ShieldCheck, Store } from 'lucide-react';
import { useShop } from '../store/ShopContext';
import { sgd } from '../lib/format';

// Terms of Use supplied by Lowest Price SG Mart (client document "Terms & Condition.pdf").
// Fees are read from live storefront settings so this page always matches checkout.

const DELIVERY_AREAS = [
  {
    title: 'Bedok Reservoir Road',
    detail: 'All Bedok Reservoir Road, Blk 101 ~ 659 Bedok Reservoir Road',
    places: ['Telok Kurau Primary School', 'Jalan Damai', 'Jalan Tenaga', 'Jalan Singa', 'Jalan Punai', 'Jalan Rimau', 'Foo Kim Lin Road', 'Urban Treasures Condo', 'EUHabitat Condo'],
  },
  {
    title: 'Ubi Avenue 1',
    detail: 'Blk 301 Ubi Ave 1 ~ Blk 352 Ubi Ave 1',
    places: ['Maha Bodhi Primary School', 'Manjusri Secondary School'],
  },
  {
    title: 'Kembangan',
    detail: 'Kembangan areas',
    places: ['Lengkong Tiga', 'Jalan Daud', 'Lengkong Tujoh', 'Lengkong Lima', 'Lengkong Satu', 'Lengkong Empat', 'Jalan Senang', 'Lor Melayu', 'Lor Marazuki', 'Lor Marican', 'Jalan Ismail', 'Jalan Awang', 'Lorong Mydin'],
  },
  { title: 'Kaki Bukit', detail: 'All Kaki Bukit Road, all Kaki Bukit Avenue', places: [] },
  { title: 'Frankel Avenue', detail: 'Frankel Avenue', places: [] },
];

const SECTIONS = [
  ['terms', 'Terms of Use'],
  ['eligibility', 'Who can use the Platform'],
  ['about', 'About Lowest Price SG Mart'],
  ['delivery', 'Delivery areas'],
  ['requirements', 'Delivery requirements'],
  ['account', 'Creating an account'],
  ['pickup', 'In-store pick up'],
  ['privacy', 'Privacy policy'],
];

function Section({ id, title, children }) {
  return (
    <section id={id} className="scroll-mt-28 border-t border-line pt-8 first:border-t-0 first:pt-0">
      <h2 className="text-xl font-extrabold md:text-2xl">{title}</h2>
      <div className="mt-4 space-y-4 leading-relaxed text-[#444]">{children}</div>
    </section>
  );
}

export default function TermsPage() {
  const { settings } = useShop();

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-8 md:py-12">
      <div className="rounded-2xl bg-gradient-to-br from-[#0c831f] to-[#3fae4f] px-6 py-8 text-white md:px-10 md:py-10">
        <p className="text-xs font-bold uppercase tracking-wider text-white/80">Legal</p>
        <h1 className="mt-2 text-3xl font-extrabold md:text-4xl">Terms & Conditions</h1>
        <p className="mt-2 max-w-xl text-white/90">Please read these Terms carefully before creating an account or using our Platform.</p>
      </div>

      <div className="mt-8 grid gap-10 md:grid-cols-[220px_1fr]">
        <nav aria-label="On this page" className="hidden md:block">
          <ul className="sticky top-28 space-y-1 text-sm">
            {SECTIONS.map(([id, label]) => (
              <li key={id}><a href={`#${id}`} className="block rounded-lg px-3 py-2 font-semibold text-muted hover:bg-brand-soft hover:text-brand">{label}</a></li>
            ))}
          </ul>
        </nav>

        <article className="min-w-0 space-y-10">
          <Section id="terms" title="Terms of Use">
            <p>
              These Terms of Use (including all other terms, policies, notices, guidelines, and forms referenced or otherwise available on the Platform
              (“<b>Terms</b>”) govern your use of the websites and mobile applications provided by <b>LOWEST PRICE SG MART</b>.
            </p>
            <p><b>Territory</b> shall mean the Republic of Singapore.</p>
            <p>
              The “<b>Services</b>” we provide or make available include (a) the Platform, and (b) the services provided by our Lowest Price SG MART Platform.
              Any new features added to the Services are also subject to these Terms. These Terms govern your use of Services provided by Lowest Price SG Mart.
            </p>
            <p>
              By accessing and using the Platform, you agree that you have read, understood and accepted the Terms and consent to the processing of your
              personal data in accordance with the terms set out in the <a href="#privacy" className="font-semibold text-brand">Privacy Statement</a>.
              If you do not agree with the Terms, please do not access or use the Platform, or the Services.
            </p>
          </Section>

          <Section id="eligibility" title="Who can use the Platform">
            <p>The Platform may be used by:</p>
            <ol className="list-[lower-alpha] space-y-1 pl-6">
              <li>natural persons who have reached 18 years of age;</li>
              <li>corporate legal entities, e.g. companies.</li>
            </ol>
            <p>
              Where applicable, these Terms shall be subject to country-specific provisions as set out herein. You confirm and guarantee that you are at least
              18 years of age and possess the legal capacity to enter into a binding agreement.
            </p>
            <p>
              Users below the age of 18 must obtain consent from parent(s) or legal guardian(s), who by accepting these Terms shall agree to take responsibility
              for your actions and any charges associated with your use of the Platform and/or purchase of Goods. If you do not have consent from your parent(s)
              or legal guardian(s), you must stop using/accessing the Platform immediately.
            </p>
            <p>All photos and images of the Goods shown on the Platform are for illustrative purposes only and may differ from the actual Goods.</p>
            <p>For the purpose of these Terms, the word “rider” shall be deemed to include rider, walker, cyclist, motorcyclist and courier (as the case may be).</p>
            <p>For customer support, you may reach out to us via our in-app customer support chat feature or the Help Center available on our Platform.</p>
          </Section>

          <Section id="about" title="About Lowest Price SG Mart">
            <div className="flex gap-4 rounded-xl bg-brand-soft p-4">
              <Store className="mt-0.5 shrink-0 text-brand" size={22} />
              <p>
                Lowest Price SG Mart officially launched on <b>22 September 2025</b> in the Southeast Region of Singapore, located at <b>Bedok Reservoir Road</b>.
                We have been onboard with GrabMart since the day we officially launched.
              </p>
            </div>
          </Section>

          <Section id="delivery" title="Delivery areas">
            <p>
              Delivery areas on our GrabMart platform cover a radius of 1 km ~ 8 km. For our own website and apps, delivery only covers the areas near our
              store, as listed below:
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {DELIVERY_AREAS.map((area, i) => (
                <div key={area.title} className="rounded-xl border border-line bg-white p-4">
                  <p className="flex items-center gap-2 font-extrabold text-ink">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand text-xs text-white">{i + 1}</span>
                    {area.title}
                  </p>
                  <p className="mt-2 flex gap-1.5 text-sm"><MapPin size={15} className="mt-0.5 shrink-0 text-brand" />{area.detail}</p>
                  {area.places.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {area.places.map((p) => <span key={p} className="rounded-full bg-[#f3f4f6] px-2.5 py-1 text-xs font-semibold text-[#555]">{p}</span>)}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Section>

          <Section id="requirements" title="Delivery requirements">
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ['Minimum order', sgd(settings.minimumOrder), 'to avoid the small order fee'],
                ['Delivery fee', sgd(settings.deliveryFee), 'per delivery order'],
                ['Platform fee', sgd(settings.platformFee), 'per delivery order'],
              ].map(([label, value, note]) => (
                <div key={label} className="rounded-xl border border-line bg-white p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted">{label}</p>
                  <p className="mt-1 text-2xl font-extrabold text-ink">{value}</p>
                  <p className="text-xs text-muted">{note}</p>
                </div>
              ))}
            </div>
            {settings.smallOrderFeeEnabled && (
              <p className="flex gap-2 text-sm"><Bike size={16} className="mt-0.5 shrink-0 text-brand" />
                Orders below {sgd(settings.minimumOrder)} have a small order fee of {sgd(settings.smallOrderFee)} applied.</p>
            )}
          </Section>

          <Section id="account" title="Creating an account">
            <p>You do not need a password to use Lowest Price SG Mart. Your account is linked to your mobile number:</p>
            <ol className="list-decimal space-y-2 pl-6">
              <li>Enter your mobile number.</li>
              <li>Enter the 6-digit one-time code (OTP) we send you by SMS.</li>
              <li>If you are new, tell us about yourself: your full name, email address and date of birth. Gender and a profile photo are optional.</li>
            </ol>
            <p>
              The same mobile number logs you in on both our customer app and our website, so your orders, vouchers and loyalty points are available on
              either. Please keep your mobile number up to date and do not share your OTP with anyone.
            </p>
          </Section>

          <Section id="pickup" title="In-store pick up (Singapore islandwide customers)">
            <p>Pick up orders are open to customers islandwide in Singapore.</p>
            <ol className="list-decimal space-y-2 pl-6">
              <li>Browse our products and add items to your cart. You can do this as a guest, without logging in.</li>
              <li>At checkout, log in with your mobile number and the one-time code (OTP) we send you by SMS. If you are new, your account is created automatically.</li>
              <li>Choose store pick up, then check out and pay. An order ID will be created in your app.</li>
              <li>When you reach our store, match the order ID to make sure it is the correct one, then pick up your order and complete it in the app.</li>
            </ol>
            <p className="rounded-xl bg-[#fff7e6] p-4 text-sm font-semibold text-[#8a5a00]">Note: there is no minimum order amount for pick up orders.</p>
          </Section>

          <Section id="privacy" title="Privacy policy">
            {settings.privacyText
              ? <p className="whitespace-pre-line">{settings.privacyText}</p>
              : <p className="flex gap-2"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-brand" />Our privacy policy will be published here soon.</p>}
          </Section>

          <p className="border-t border-line pt-6 text-sm text-muted">
            Questions about these Terms? Contact us through the customer support chat in our app or the Help Center. <Link to="/" className="font-semibold text-brand">Back to shopping</Link>
          </p>
        </article>
      </div>
    </div>
  );
}
