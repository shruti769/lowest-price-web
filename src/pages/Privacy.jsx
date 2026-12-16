import { Link } from 'react-router-dom';
import { useShop } from '../store/ShopContext';
import { useDocumentTitle } from '../lib/useDocumentTitle';

// Privacy Policy supplied by Lowest Price SG Mart (client document "PRIVACY POLICY.pdf"), text kept as given.

const ADDRESS = '118 BEDOK RESERVOIR ROAD, #01-74, Singapore 470118';

const SECTIONS = [
  ['intro', 'About this policy'],
  ['who', 'Who are we'],
  ['orders', 'Order processing'],
  ['access', 'Who can access your data'],
];

function Section({ id, title, children }) {
  return (
    <section id={id} className="scroll-mt-28 border-t border-line pt-8 first:border-t-0 first:pt-0">
      <h2 className="text-xl font-extrabold md:text-2xl">{title}</h2>
      <div className="mt-4 space-y-4 leading-relaxed text-[#444]">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  useDocumentTitle('Privacy Policy');
  const { settings } = useShop();
  const adminText = settings.privacyText.trim();
  return (
    <div className="mx-auto max-w-[1100px] px-4 py-8 md:py-12">
      <div className="rounded-2xl bg-gradient-to-br from-[#0c831f] to-[#3fae4f] px-6 py-8 text-white md:px-10 md:py-10">
        <p className="text-xs font-bold uppercase tracking-wider text-white/80">Legal</p>
        <h1 className="mt-2 text-3xl font-extrabold md:text-4xl">Privacy Policy for Customers</h1>
        <p className="mt-2 max-w-xl text-white/90">What personal data we process, why we process it, and who receives it.</p>
      </div>

      {adminText ? (
        // Text written by the store in the admin app wins; line breaks are kept as typed.
        <article className="mt-8 whitespace-pre-line break-words leading-relaxed text-[#444]">{adminText}</article>
      ) : (
      <div className="mt-8 grid gap-10 md:grid-cols-[220px_1fr]">
        <nav aria-label="On this page" className="hidden md:block">
          <ul className="sticky top-28 space-y-1 text-sm">
            {SECTIONS.map(([id, label]) => (
              <li key={id}><a href={`#${id}`} className="block rounded-lg px-3 py-2 font-semibold text-muted hover:bg-brand-soft hover:text-brand">{label}</a></li>
            ))}
          </ul>
        </nav>

        <article className="min-w-0 space-y-10">
          <Section id="intro" title="About this Privacy Policy">
            <p>
              This Privacy Policy aims to clarify what personal data we process, why we process it, who receives your data and how you can exercise
              your legal rights.
            </p>
            <p>
              In this Privacy Policy, “<b>personal data</b>” means any information which directly identifies you as a person (like the combination of
              your full name and address), or can be used to identify you as a person (like a user ID connected to your identity). Similarly,
              “<b>processing</b>” refers to any operation performed on your personal data, for example the collection, storage, use, disclosure, or
              destruction of your personal data.
            </p>
          </Section>

          <Section id="who" title="Who are we and how can you reach us?">
            <p>
              We are <b>LOWEST PRICE SG MART</b> and we are located at{' '}
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ADDRESS)}`} target="_blank" rel="noreferrer" className="font-semibold text-brand underline">{ADDRESS}</a>.
            </p>
            <p>
              With regard to your privacy, it is us who decide how and for what purposes your personal data is processed. In data protection language
              that makes us a so-called “<b>data controller</b>” (the party responsible for how your personal data is processed).
            </p>
          </Section>

          <Section id="orders" title="Order Processing">
            <p>
              Once you have successfully registered to our platform, you can place your order. To process the order you placed on our platform, we need
              to receive your personal data.
            </p>
            <p>
              To process your order, we need your <b>account data</b> as well as your <b>order and delivery data</b> including your address, postcode,
              city, country, longitude and latitude, order ID, your order instructions, product names and quantities.
            </p>
            <p>
              This information is necessary for us to forward your order for the following steps to ensure the successful delivery of your order.
              Without this information, we would be unable to take necessary steps to fulfill our contractual obligations to you.
            </p>
            <p>We will process the data we process for this purpose for the same duration as your other account data.</p>
          </Section>

          <Section id="access" title="Who can access your data?">
            <p>
              Your account data is personal and private to you. No third party is allowed to access your account or your orders on our app without
              your permission.
            </p>
          </Section>

          <p className="border-t border-line pt-6 text-sm text-muted">
            See also our <Link to="/terms" className="font-semibold text-brand">Terms &amp; Conditions</Link>. <Link to="/" className="font-semibold text-brand">Back to shopping</Link>
          </p>
        </article>
      </div>
      )}
    </div>
  );
}
