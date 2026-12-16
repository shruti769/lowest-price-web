import { Link } from 'react-router-dom';
import { useShop } from '../store/ShopContext';

// "Chat with the store" on an order. Says so when the store wrote last (for example "we only have 2 left"),
// until the customer replies or opens the chat.
export default function StoreChatLink() {
  const { storeChat } = useShop();
  const { message, markSeen } = storeChat;
  if (!message) return <Link to="/help?chat=1" className="card mt-4 block p-4 text-sm font-bold text-brand">Chat with the store →</Link>;
  return (
    <Link to="/help?chat=1" onClick={() => markSeen(message.at)} className="mt-4 block rounded-2xl border border-[#f5e1b8] bg-[#fff8e6] p-4 text-sm">
      <span className="block text-base font-extrabold text-[#8a5a00]">The store sent you a message</span>
      {message.body && <span className="mt-1 line-clamp-2 text-ink">{message.body}</span>}
      <span className="mt-2 block font-bold text-brand">Open chat →</span>
    </Link>
  );
}
