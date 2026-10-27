import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Star, MessageSquare, Activity, PieChart, Settings, X, CheckCircle2, Zap, MessageCircle, Bot, Send, Trash2 } from 'lucide-react';
import WhatsAppHealthBadge from '../components/WhatsAppHealthBadge';

const CustomerReviewSystem = () => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ reviews: [], summary: null });
  const [showConfig, setShowConfig] = useState(false);
  const [testNumber, setTestNumber] = useState('');
  const [config, setConfig] = useState({
    enabled: true,
    delayDays: 7,
    question: "How are the results so far?",
    option1: "Excellent 🤩",
    option2: "Good 🙂",
    option3: "Average 😐",
    option4: "Poor 😞",
    followUpOp1: "We're thrilled you had an excellent experience! Please support us by leaving a Google Review: [Link]",
    followUpOp2: "Thank you for your feedback! We're glad you liked it.",
    followUpOp3: "Thank you for your feedback. We are always looking for ways to improve.",
    followUpOp4: "We are so sorry to hear about your experience. A manager will reach out to you shortly to resolve this."
  });

  useEffect(() => {
    async function fetchData() {
      try {
        const [res, setRes] = await Promise.all([
          fetch('/api/retention/reviews'),
          fetch('/api/retention/review-settings')
        ]);
        const json = await res.json();
        const setJson = await setRes.json();
        if (json.success) setData({ reviews: json.reviews, summary: json.summary });
        if (setJson.success && setJson.setting) setConfig(setJson.setting);
      } catch (err) {
        console.error(err);
      }
      setLoading(false);
    };
    fetchData();
  }, []);

  const { reviews, summary } = data;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
        
        <div style={{ padding: '2rem', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <h1 style={{ margin: '0 0 0.5rem 0', fontSize: '2rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                Automated Review System <Star color="#f59e0b" fill="#f59e0b" size={24} /> <WhatsAppHealthBadge />
              </h1>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '1.1rem' }}>
                WhatsApp Polls are automatically sent to customers exactly {summary?.delayDays ?? 7} days after their purchase.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '1rem' }}>
               <button onClick={async () => {
                 if (window.confirm('Are you sure you want to clear all review logs? This cannot be undone.')) {
                   await fetch('/api/retention/reviews', { method: 'DELETE' });
                   window.location.reload();
                 }
               }} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.6rem 1.2rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--error)', cursor: 'pointer', fontWeight: 600 }}>
                 <Trash2 size={18} /> Clear Logs
               </button>
               <button onClick={() => setShowConfig(true)} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.6rem 1.2rem', borderRadius: '8px', border: 'none', background: 'var(--accent-primary)', color: 'white', cursor: 'pointer', fontWeight: 600 }}>
                 <Settings size={18} /> Configure Poll
               </button>
               <button onClick={() => window.location.reload()} style={{ padding: '0.6rem 1.2rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer', fontWeight: 600 }}>Refresh</button>
            </div>
          </div>

          {loading ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Loading reviews...</div>
          ) : (
            <>
              {/* KPI Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.5rem' }}>
                <div style={{ background: 'var(--bg-secondary)', padding: '1.5rem', borderRadius: '16px', border: '1px solid var(--border-subtle)', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem' }}><MessageSquare size={16} /> Polls Sent</div>
                  <div style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.5rem' }}>{summary?.totalSent || 0}</div>
                </div>
                <div style={{ background: 'var(--bg-secondary)', padding: '1.5rem', borderRadius: '16px', border: '1px solid var(--border-subtle)', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem' }}><Activity size={16} /> Responses</div>
                  <div style={{ fontSize: '2rem', fontWeight: 800, color: '#10b981', marginTop: '0.5rem' }}>{summary?.totalResponses || 0}</div>
                </div>
                <div style={{ background: 'var(--bg-secondary)', padding: '1.5rem', borderRadius: '16px', border: '1px solid var(--border-subtle)', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem' }}><PieChart size={16} /> Response Rate</div>
                  <div style={{ fontSize: '2rem', fontWeight: 800, color: '#3b82f6', marginTop: '0.5rem' }}>
                    {summary?.totalSent ? Math.round((summary.totalResponses / summary.totalSent) * 100) : 0}%
                  </div>
                </div>
              </div>

              {/* Ratings Summary & Log Table */}
              <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap' }}>
                
                {/* Left: Rating Breakdown */}
                <div style={{ flex: '1 1 300px', background: 'var(--bg-secondary)', padding: '1.5rem', borderRadius: '16px', border: '1px solid var(--border-subtle)' }}>
                  <h3 style={{ margin: '0 0 1.5rem 0', fontSize: '1.1rem', color: 'var(--text-primary)' }}>Customer Satisfaction</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                     {Object.entries(summary?.ratings || {}).map(([label, count], i) => (
                        <div key={i}>
                           <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem', fontSize: '0.9rem' }}>
                              <span>{label}</span>
                              <span style={{ fontWeight: 600 }}>{count}</span>
                           </div>
                           <div style={{ width: '100%', height: '8px', background: 'var(--bg-tertiary)', borderRadius: '4px', overflow: 'hidden' }}>
                              <div style={{ 
                                 height: '100%', 
                                 width: `${summary?.totalResponses ? (count / summary.totalResponses) * 100 : 0}%`, 
                                 background: label.includes('Excellent') ? '#10b981' : label.includes('Good') ? '#3b82f6' : label.includes('Average') ? '#f59e0b' : '#ef4444',
                                 borderRadius: '4px' 
                              }} />
                           </div>
                        </div>
                     ))}
                  </div>
                </div>

                {/* Right: Response Table */}
                <div style={{ flex: '2 1 500px', background: 'var(--bg-secondary)', padding: '1.5rem', borderRadius: '16px', border: '1px solid var(--border-subtle)' }}>
                  <h3 style={{ margin: '0 0 1.5rem 0', fontSize: '1.1rem', color: 'var(--text-primary)' }}>Recent Feedback</h3>
                  <div style={{ overflowX: 'auto' }}>
                     <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                        <thead>
                           <tr>
                              <th style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>Customer</th>
                              <th style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>Sent Date</th>
                              <th style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>Response</th>
                           </tr>
                        </thead>
                        <tbody>
                           {reviews.map(r => (
                              <tr key={r.id}>
                                 <td style={{ padding: '1rem', borderBottom: '1px solid var(--border-subtle)' }}>
                                    <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{r.customerName}</div>
                                    <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>{r.mobileNo}</div>
                                 </td>
                                 <td style={{ padding: '1rem', borderBottom: '1px solid var(--border-subtle)', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                                    {new Date(r.sentAt).toLocaleDateString()}
                                 </td>
                                 <td style={{ padding: '1rem', borderBottom: '1px solid var(--border-subtle)' }}>
                                    {r.selectedOption ? (
                                       <span style={{ 
                                          padding: '0.25rem 0.75rem', 
                                          borderRadius: '999px', 
                                          fontSize: '0.85rem', 
                                          fontWeight: 600,
                                          backgroundColor: r.selectedOption.includes('Excellent') ? 'rgba(16, 185, 129, 0.1)' : r.selectedOption.includes('Good') ? 'rgba(59, 130, 246, 0.1)' : r.selectedOption.includes('Average') ? 'rgba(245, 158, 11, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                                          color: r.selectedOption.includes('Excellent') ? '#10b981' : r.selectedOption.includes('Good') ? '#3b82f6' : r.selectedOption.includes('Average') ? '#f59e0b' : '#ef4444'
                                       }}>
                                          {r.selectedOption}
                                       </span>
                                    ) : (
                                       <span style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>Awaiting Response</span>
                                    )}
                                 </td>
                              </tr>
                           ))}
                           {reviews.length === 0 && (
                              <tr><td colSpan="3" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>No reviews collected yet.</td></tr>
                           )}
                        </tbody>
                     </table>
                  </div>
                </div>

              </div>
            </>
          )}
        </div>

      {showConfig && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '2rem' }}>
          <div style={{ background: 'var(--bg-primary)', borderRadius: '20px', width: '900px', maxWidth: '100%', maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', overflow: 'hidden' }}>
            
            {/* Modal Header */}
            <div style={{ padding: '1.5rem 2rem', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-secondary)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ background: 'var(--accent-primary)', color: 'white', padding: '0.5rem', borderRadius: '10px' }}>
                  <Settings size={22} />
                </div>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.25rem', color: 'var(--text-primary)', fontWeight: 700 }}>Poll Configuration</h2>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Customize your automated feedback system</p>
                </div>
              </div>
              <button onClick={() => setShowConfig(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.5rem', borderRadius: '8px' }} onMouseOver={e => e.currentTarget.style.background='var(--bg-hover)'} onMouseOut={e => e.currentTarget.style.background='transparent'}>
                <X size={24} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '2rem', overflowY: 'auto', flex: 1, display: 'flex', gap: '3rem' }}>
              
              {/* Left Column: Rules & Poll */}
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                
                <section>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', color: 'var(--text-primary)' }}>
                    <Zap size={18} color="var(--accent-primary)" /> <h3 style={{ margin: 0, fontSize: '1rem' }}>Automation Rules</h3>
                  </div>
                  <div style={{ background: 'var(--bg-secondary)', padding: '1.25rem', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                       <input type="checkbox" id="enabled" checked={config.enabled} onChange={e => setConfig({...config, enabled: e.target.checked})} style={{ width: 18, height: 18, cursor: 'pointer' }} />
                       <label htmlFor="enabled" style={{ color: 'var(--text-primary)', fontWeight: 600, cursor: 'pointer' }}>Enable Automated Polls</label>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                       <label htmlFor="delayDays" style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Send Poll after</label>
                       <input type="number" min="0" id="delayDays" value={config.delayDays} onChange={e => setConfig({...config, delayDays: parseInt(e.target.value)||0})} style={{ width: 60, padding: '0.4rem', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-primary)', color: 'var(--text-primary)', textAlign: 'center' }} />
                       <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>days <span style={{opacity:0.7}}>(0 = instant)</span></span>
                    </div>
                  </div>
                </section>

                <section>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', color: 'var(--text-primary)' }}>
                    <MessageCircle size={18} color="var(--accent-primary)" /> <h3 style={{ margin: 0, fontSize: '1rem' }}>Poll Content</h3>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '0.4rem', color: 'var(--text-secondary)', fontSize: '0.9rem', fontWeight: 500 }}>Question</label>
                      <input type="text" value={config.question} onChange={e => setConfig({...config, question: e.target.value})} style={{ width: '100%', padding: '0.8rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.95rem' }} />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                      {['option1', 'option2', 'option3', 'option4'].map((opt, idx) => (
                        <div key={opt}>
                          <label style={{ display: 'block', marginBottom: '0.4rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Option {idx + 1}</label>
                          <input type="text" value={config[opt]} onChange={e => setConfig({...config, [opt]: e.target.value})} style={{ width: '100%', padding: '0.8rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.9rem' }} />
                        </div>
                      ))}
                    </div>
                  </div>
                </section>

              </div>

              {/* Right Column: Smart Replies & Test */}
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                
                <section>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', color: 'var(--text-primary)' }}>
                    <Bot size={18} color="var(--accent-primary)" /> <h3 style={{ margin: 0, fontSize: '1rem' }}>Smart Follow-up Replies</h3>
                  </div>
                  <p style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem', marginTop: '-0.5rem', marginBottom: '1rem' }}>Instant dynamic replies sent back based on their vote.</p>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {[1, 2, 3, 4].map((num) => {
                       const optKey = `option${num}`;
                       const fupKey = `followUpOp${num}`;
                       return (
                         <div key={num} style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '10px', border: '1px solid var(--border-subtle)', position: 'relative' }}>
                            <div style={{ position: 'absolute', top: '-10px', left: '15px', background: 'var(--bg-primary)', padding: '0 8px', fontSize: '0.75rem', color: 'var(--accent-primary)', fontWeight: 700, borderRadius: '4px', border: '1px solid var(--border-subtle)' }}>
                              If: {config[optKey]}
                            </div>
                            <textarea value={config[fupKey] || ''} onChange={e => setConfig({...config, [fupKey]: e.target.value})} rows={2} placeholder="No reply configured" style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: 'none', background: 'transparent', color: 'var(--text-primary)', resize: 'none', outline: 'none', fontSize: '0.9rem' }} />
                         </div>
                       );
                    })}
                  </div>
                </section>

              </div>
            </div>
            
            {/* Footer with Test and Save */}
            <div style={{ padding: '1.5rem 2rem', background: 'var(--bg-secondary)', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'var(--bg-primary)', padding: '0.4rem', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                <input type="text" placeholder="10-digit number" value={testNumber} onChange={e => setTestNumber(e.target.value)} style={{ width: '130px', padding: '0.5rem', border: 'none', background: 'transparent', outline: 'none', color: 'var(--text-primary)', fontSize: '0.9rem' }} />
                <button 
                  onClick={async () => {
                     if (!testNumber) return toast.error('Enter a mobile number to test.');
                     try {
                        const res = await fetch('/api/retention/test-poll', {
                           method: 'POST',
                           headers: { 'Content-Type': 'application/json' },
                           body: JSON.stringify({ 
                             mobileNo: testNumber.length === 10 ? `91${testNumber}` : testNumber, 
                             question: config.question, 
                             options: [config.option1, config.option2, config.option3, config.option4].filter(Boolean) 
                           })
                        });
                        const data = await res.json();
                        if (data.success) toast.error('Test sent! Check your WhatsApp.');
                        else toast.error('Error: ' + data.error);
                     } catch  { toast.error('Failed to send test poll.'); }
                  }}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.5rem 1rem', borderRadius: '6px', background: 'rgba(59, 130, 246, 0.1)', color: 'var(--accent-primary)', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem' }}
                  onMouseOver={e => e.currentTarget.style.background='rgba(59, 130, 246, 0.2)'} onMouseOut={e => e.currentTarget.style.background='rgba(59, 130, 246, 0.1)'}>
                  <Send size={14} /> Send Test
                </button>
              </div>

              <div style={{ display: 'flex', gap: '1rem' }}>
                <button onClick={() => setShowConfig(false)} style={{ padding: '0.75rem 1.5rem', borderRadius: '8px', background: 'transparent', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', cursor: 'pointer', fontWeight: 600 }}>
                  Cancel
                </button>
                <button 
                  onClick={async () => {
                    try {
                      await fetch('/api/retention/review-settings', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(config)
                      });
                      setShowConfig(false);
                      toast.success('Poll settings saved successfully!');
                    } catch  {
                      toast.error('Error saving settings');
                    }
                  }}
                  style={{ padding: '0.75rem 1.5rem', borderRadius: '8px', background: 'var(--accent-primary)', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem', boxShadow: '0 4px 12px rgba(59, 130, 246, 0.3)' }}
                  onMouseOver={e => e.currentTarget.style.transform='translateY(-1px)'} onMouseOut={e => e.currentTarget.style.transform='none'}>
                  <CheckCircle2 size={18} /> Save Settings
                </button>
              </div>

            </div>

          </div>
        </div>
      )}

    </div>
  );
};

export default CustomerReviewSystem;
