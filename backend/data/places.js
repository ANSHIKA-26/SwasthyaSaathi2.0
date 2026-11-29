// Real cities and areas with their PIN codes and map points.
// They let people search by speaking a place name, even with no internet place search.
export const CITIES = [
  {
    key: 'bengaluru', name: 'Bengaluru', names: { hi: 'बेंगलुरु' }, state: 'Karnataka', lat: 12.9716, lng: 77.5946,
    aliases: ['bengaluru', 'bangalore', 'bangaluru', 'banglore', 'बेंगलुरु', 'बेंगलूरु', 'बैंगलोर', 'ಬೆಂಗಳೂರು', 'பெங்களூர்*', 'বেঙ্গালুরু', 'బెంగళూరు'],
  },
  {
    key: 'delhi', name: 'Delhi', names: { hi: 'दिल्ली' }, state: 'Delhi', lat: 28.6139, lng: 77.209,
    aliases: ['delhi', 'new delhi', 'dilli', 'दिल्ली', 'नई दिल्ली', 'டெல்லி', 'দিল্লি', 'ఢిల్లీ', 'ದೆಹಲಿ', 'ദില്ലി', 'دہلی', 'دلی'],
  },
  {
    key: 'mumbai', name: 'Mumbai', names: { hi: 'मुंबई' }, state: 'Maharashtra', lat: 19.076, lng: 72.8777,
    aliases: ['mumbai', 'bombay', 'मुंबई', 'मुम्बई', 'बंबई', 'மும்பை', 'মুম্বাই', 'ముంబై', 'ಮುಂಬೈ', 'മുംബൈ', 'મુંબઈ', 'ممبئی'],
  },
  {
    key: 'chennai', name: 'Chennai', names: { hi: 'चेन्नई' }, state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707,
    aliases: ['chennai', 'madras', 'चेन्नई', 'चेन्नै', 'சென்னை*', 'மதராஸ்', 'চেন্নাই', 'చెన్నై', 'ಚೆನ್ನೈ', 'ചെന്നൈ'],
  },
  {
    key: 'kolkata', name: 'Kolkata', names: { hi: 'कोलकाता' }, state: 'West Bengal', lat: 22.5726, lng: 88.3639,
    aliases: ['kolkata', 'calcutta', 'कोलकाता', 'कलकत्ता', 'কলকাতা*', 'கொல்கத்தா', 'కోల్‌కతా', 'ಕೋಲ್ಕತ್ತಾ'],
  },
  {
    key: 'hyderabad', name: 'Hyderabad', names: { hi: 'हैदराबाद' }, state: 'Telangana', lat: 17.385, lng: 78.4867,
    aliases: ['hyderabad', 'हैदराबाद', 'హైదరాబాద్*', 'ஹைதராபாத்', 'হায়দ্রাবাদ', 'ಹೈದರಾಬಾದ್', 'حیدرآباد'],
  },
  {
    key: 'lucknow', name: 'Lucknow', names: { hi: 'लखनऊ' }, state: 'Uttar Pradesh', lat: 26.8467, lng: 80.9462,
    aliases: ['lucknow', 'lakhnau', 'लखनऊ', 'لکھنؤ'],
  },
  {
    key: 'jaipur', name: 'Jaipur', names: { hi: 'जयपुर' }, state: 'Rajasthan', lat: 26.9124, lng: 75.7873,
    aliases: ['jaipur', 'जयपुर', 'ஜெய்ப்பூர்', 'জয়পুর'],
  },
];

export const LOCALITIES = [
  // Bengaluru
  { key: 'jayanagar', name: 'Jayanagar', names: { hi: 'जयनगर' }, city: 'bengaluru', pincode: '560011', lat: 12.9279, lng: 77.5831, aliases: ['jayanagar', 'jaya nagar', 'जयनगर', 'जया नगर', 'जय नगर', 'जैनगर', 'जै नगर', 'ಜಯನಗರ', 'ஜெயநகர்', 'జయనగర్'] },
  { key: 'shivajinagar', name: 'Shivajinagar', names: { hi: 'शिवाजीनगर' }, city: 'bengaluru', pincode: '560051', lat: 12.9857, lng: 77.6057, aliases: ['shivajinagar', 'shivaji nagar', 'शिवाजीनगर', 'शिवाजी नगर', 'ಶಿವಾಜಿನಗರ'] },
  { key: 'koramangala', name: 'Koramangala', names: { hi: 'कोरमंगला' }, city: 'bengaluru', pincode: '560034', lat: 12.9352, lng: 77.6245, aliases: ['koramangala', 'कोरमंगला', 'ಕೋರಮಂಗಲ'] },
  { key: 'malleshwaram', name: 'Malleshwaram', names: { hi: 'मल्लेश्वरम' }, city: 'bengaluru', pincode: '560003', lat: 13.0035, lng: 77.5647, aliases: ['malleshwaram', 'malleswaram', 'मल्लेश्वरम', 'ಮಲ್ಲೇಶ್ವರಂ'] },
  { key: 'indiranagar', name: 'Indiranagar', names: { hi: 'इंदिरानगर' }, city: 'bengaluru', pincode: '560038', lat: 12.9719, lng: 77.6412, aliases: ['indiranagar', 'indira nagar', 'इंदिरानगर', 'ಇಂದಿರಾನಗರ'] },
  { key: 'btm_layout', name: 'BTM Layout', names: { hi: 'बीटीएम लेआउट' }, city: 'bengaluru', pincode: '560076', lat: 12.9166, lng: 77.6101, aliases: ['btm layout', 'btm', 'बीटीएम'] },
  { key: 'whitefield', name: 'Whitefield', names: { hi: 'व्हाइटफील्ड' }, city: 'bengaluru', pincode: '560066', lat: 12.9698, lng: 77.75, aliases: ['whitefield', 'white field', 'व्हाइटफील्ड', 'ವೈಟ್‌ಫೀಲ್ಡ್'] },
  // Delhi
  { key: 'karol_bagh', name: 'Karol Bagh', names: { hi: 'करोल बाग' }, city: 'delhi', pincode: '110005', lat: 28.6514, lng: 77.1907, aliases: ['karol bagh', 'karolbagh', 'करोल बाग', 'करोलबाग'] },
  { key: 'lajpat_nagar', name: 'Lajpat Nagar', names: { hi: 'लाजपत नगर' }, city: 'delhi', pincode: '110024', lat: 28.5677, lng: 77.2433, aliases: ['lajpat nagar', 'लाजपत नगर'] },
  { key: 'dwarka', name: 'Dwarka', names: { hi: 'द्वारका' }, city: 'delhi', pincode: '110075', lat: 28.5921, lng: 77.046, aliases: ['dwarka', 'द्वारका'] },
  { key: 'rohini', name: 'Rohini', names: { hi: 'रोहिणी' }, city: 'delhi', pincode: '110085', lat: 28.733, lng: 77.11, aliases: ['rohini', 'रोहिणी'] },
  { key: 'connaught_place', name: 'Connaught Place', names: { hi: 'कनॉट प्लेस' }, city: 'delhi', pincode: '110001', lat: 28.6315, lng: 77.2167, aliases: ['connaught place', 'कनॉट प्लेस', 'rajiv chowk'] },
  { key: 'mayur_vihar', name: 'Mayur Vihar', names: { hi: 'मयूर विहार' }, city: 'delhi', pincode: '110091', lat: 28.6077, lng: 77.2944, aliases: ['mayur vihar', 'मयूर विहार'] },
  // Mumbai
  { key: 'dadar', name: 'Dadar', names: { hi: 'दादर' }, city: 'mumbai', pincode: '400014', lat: 19.0178, lng: 72.8478, aliases: ['dadar', 'दादर'] },
  { key: 'andheri', name: 'Andheri', names: { hi: 'अंधेरी' }, city: 'mumbai', pincode: '400069', lat: 19.1136, lng: 72.8697, aliases: ['andheri', 'अंधेरी'] },
  { key: 'borivali', name: 'Borivali', names: { hi: 'बोरीवली' }, city: 'mumbai', pincode: '400092', lat: 19.2307, lng: 72.8567, aliases: ['borivali', 'borivli', 'बोरीवली', 'बोरिवली'] },
  { key: 'bandra', name: 'Bandra', names: { hi: 'बांद्रा' }, city: 'mumbai', pincode: '400050', lat: 19.0596, lng: 72.8295, aliases: ['bandra', 'बांद्रा'] },
  // Chennai
  { key: 't_nagar', name: 'T. Nagar', names: { hi: 'टी नगर' }, city: 'chennai', pincode: '600017', lat: 13.0418, lng: 80.2341, aliases: ['t nagar', 'thyagaraya nagar', 'टी नगर', 'தி நகர்', 'தியாகராய நகர்'] },
  { key: 'mylapore', name: 'Mylapore', names: { hi: 'मायलापुर' }, city: 'chennai', pincode: '600004', lat: 13.0368, lng: 80.2676, aliases: ['mylapore', 'मायलापुर', 'மயிலாப்பூர்'] },
  { key: 'tambaram', name: 'Tambaram', names: { hi: 'तांबरम' }, city: 'chennai', pincode: '600045', lat: 12.9249, lng: 80.1, aliases: ['tambaram', 'तांबरम', 'தாம்பரம்'] },
  { key: 'adyar', name: 'Adyar', names: { hi: 'अड्यार' }, city: 'chennai', pincode: '600020', lat: 13.0012, lng: 80.2565, aliases: ['adyar', 'अड्यार', 'அடையாறு'] },
  // Kolkata
  { key: 'salt_lake', name: 'Salt Lake', names: { hi: 'सॉल्ट लेक' }, city: 'kolkata', pincode: '700064', lat: 22.5867, lng: 88.4171, aliases: ['salt lake', 'saltlake', 'bidhannagar', 'सॉल्ट लेक', 'সল্টলেক', 'সল্ট লেক', 'বিধাননগর'] },
  { key: 'park_circus', name: 'Park Circus', names: { hi: 'पार्क सर्कस' }, city: 'kolkata', pincode: '700017', lat: 22.5391, lng: 88.3657, aliases: ['park circus', 'पार्क सर्कस', 'পার্ক সার্কাস'] },
  { key: 'ballygunge', name: 'Ballygunge', names: { hi: 'बालीगंज' }, city: 'kolkata', pincode: '700019', lat: 22.528, lng: 88.3659, aliases: ['ballygunge', 'बालीगंज', 'বালিগঞ্জ'] },
  // Hyderabad
  { key: 'koti', name: 'Koti', names: { hi: 'कोटी' }, city: 'hyderabad', pincode: '500095', lat: 17.384, lng: 78.481, aliases: ['koti', 'कोटी', 'కోఠి'] },
  { key: 'kukatpally', name: 'Kukatpally', names: { hi: 'कुकटपल्ली' }, city: 'hyderabad', pincode: '500072', lat: 17.4948, lng: 78.3996, aliases: ['kukatpally', 'कुकटपल्ली', 'కూకట్‌పల్లి'] },
  { key: 'ameerpet', name: 'Ameerpet', names: { hi: 'अमीरपेट' }, city: 'hyderabad', pincode: '500016', lat: 17.4375, lng: 78.4483, aliases: ['ameerpet', 'अमीरपेट', 'అమీర్‌పేట్'] },
  // Lucknow
  { key: 'aminabad', name: 'Aminabad', names: { hi: 'अमीनाबाद' }, city: 'lucknow', pincode: '226018', lat: 26.8466, lng: 80.9286, aliases: ['aminabad', 'अमीनाबाद'] },
  { key: 'gomti_nagar', name: 'Gomti Nagar', names: { hi: 'गोमती नगर' }, city: 'lucknow', pincode: '226010', lat: 26.859, lng: 81.006, aliases: ['gomti nagar', 'gomtinagar', 'गोमती नगर'] },
  { key: 'hazratganj', name: 'Hazratganj', names: { hi: 'हज़रतगंज' }, city: 'lucknow', pincode: '226001', lat: 26.85, lng: 80.947, aliases: ['hazratganj', 'हज़रतगंज'] },
  // Jaipur
  { key: 'c_scheme', name: 'C-Scheme', names: { hi: 'सी-स्कीम' }, city: 'jaipur', pincode: '302001', lat: 26.9077, lng: 75.8, aliases: ['c scheme', 'सी स्कीम'] },
  { key: 'malviya_nagar', name: 'Malviya Nagar', names: { hi: 'मालवीय नगर' }, city: 'jaipur', pincode: '302017', lat: 26.8549, lng: 75.8243, aliases: ['malviya nagar', 'मालवीय नगर'] },
  { key: 'mansarovar', name: 'Mansarovar', names: { hi: 'मानसरोवर' }, city: 'jaipur', pincode: '302020', lat: 26.8505, lng: 75.7628, aliases: ['mansarovar', 'मानसरोवर'] },
];
