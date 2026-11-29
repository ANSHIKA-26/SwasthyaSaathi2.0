// Big government hospitals that OpenStreetMap often does not mark as government
// (for example "Safdarjung Hospital" has no "government" tag and no "Govt" in its name).
// A name only counts within 50 km of its city, so a private hospital with a similar name elsewhere is
// never picked up. Places marked private, army, railway or AYUSH-only are still left out.
//
// "*" at the end = more words may follow ("kidwai*" also matches "Kidwai Memorial Institute of Oncology").
// "^" at the start = the name must start with these words.
export const KNOWN_GOVERNMENT_HOSPITALS = {
  delhi: [
    'safdarjung hospital*', 'vardhman mahavir medical college*', 'ram manohar lohia*', 'rml hospital*', 'dr rml*',
    'atal bihari vajpayee institute of medical*', 'lady hardinge*', 'kalawati saran*', 'sucheta kriplani*',
    'lok nayak*', 'loknayak*', 'lnjp*', 'g b pant*', 'gb pant*', 'govind ballabh pant*', 'gipmer',
    'maulana azad medical*', 'maulana azad institute of dental*', 'guru nanak eye*', 'sushruta trauma*',
    'hindu rao*', 'kasturba hospital*', 'guru teg bahadur*', 'gtb hospital*', 'deen dayal upadhyay*',
    'deen dayal upadhyaya*', 'ddu hospital*', 'lal bahadur shastri hospital*', 'sanjay gandhi memorial*',
    'baba saheb ambedkar*', 'babasaheb ambedkar*', 'dr baba saheb ambedkar*', 'rajiv gandhi super speciality*',
    'ihbas', 'institute of human behaviour*', 'chacha nehru bal*', 'rajan babu*', 'maharishi valmiki*',
    'maharshi valmiki*', 'jag pravesh chandra*', 'guru gobind singh hospital', 'guru gobind singh govt*',
    'guru gobind singh government*', 'vallabhbhai patel chest*', 'viswanathan chest*', 'acharya shree bhikshu*',
    'acharya shri bhikshu*', 'bhagwan mahavir hospital', 'palika maternity*', 'janakpuri super speciality*',
    'dr hedgewar*', 'hedgewar arogya*', 'swami dayanand hospital*', 'jai prakash narayan apex trauma*',
    'jpn apex trauma*', 'madan mohan malaviya hospital*', 'madan mohan malviya hospital*', 'rao tula ram*',
    'satyawadi raja harish chandra*', 'raja harish chandra hospital*', 'babu jagjivan ram*', 'babu jagjiwan ram*',
    'n c joshi*', 'dada dev*', 'national institute of tuberculosis*', 'sports injury cent*',
    // "DGD" = Delhi Government Dispensary.
    '^dgd*',
  ],
  bengaluru: [
    'victoria hospital*', 'bowring*', 'lady curzon*', 'k c general*', 'kc general*', 'sri jayadeva*',
    'jayadeva institute*', 'jayadeva hospital*', 'kidwai*',
    'vani vilas*', 'vanivilas*', 'minto*', 'sanjay gandhi institute of trauma*', 'sanjay gandhi hospital*',
    'sanjay gandhi accident*', 'indira gandhi institute of child*', 'rajiv gandhi institute of chest*',
    'bangalore medical college*', 'bengaluru medical college*', 'c v raman general*', 'cv raman general*',
    'sir c v raman*', 'jayanagar general*', 'epidemic diseases hospital*', 'institute of nephro*', 'nephro urology*',
    // BBMP runs the "referral hospitals" in the city's wards.
    'referral hospital*', 'referal hospital*',
  ],
  mumbai: [
    'kem hospital*', 'k e m hospital*', 'king edward memorial*', 'seth g s medical*', 'seth gs medical*',
    'sion hospital*', 'lokmanya tilak*', 'nair hospital*', 'b y l nair*', 'byl nair*', 'j j hospital*',
    'jj hospital*', 'sir j j*', 'sir jj*', 'grant medical college*', 'cooper hospital*', 'r n cooper*',
    'gokuldas tejpal*', 'g t hospital*', 'gt hospital*', 'st george s hospital*', 'saint george s hospital*',
    'kasturba hospital*', 'tata memorial*', 'cama and albless*', 'cama hospital*', 'rajawadi*', 'k b bhabha*',
    'kb bhabha*', 'bhabha hospital*', 'v n desai*', 'vn desai*', '^shatabdi hospital*', '^bhagwati hospital*',
    'm t agarwal*', 'mt agarwal*',
  ],
  chennai: [
    'stanley medical college*', 'stanley hospital*', 'kilpauk medical college*', 'institute of child health*',
    'institute of obstetrics and gynaecology*', 'regional institute of ophthalmology*', 'omandurar*',
    'kasturba gandhi hospital*', 'madras medical college*', 'tambaram sanatorium*',
  ],
  kolkata: [
    'sskm*', 'seth sukhlal karnani*', 'ipgme*', 'institute of post graduate medical*', '^medical college*',
    'calcutta medical college*', 'nil ratan sircar*', 'nilratan sircar*', 'nrs medical*', 'n r s medical*',
    'r g kar*', 'rg kar*', 'calcutta national medical*', 'chittaranjan national cancer*', 'chittaranjan seva sadan*',
    'chittaranjan sishu sadan*', 'm r bangur*', 'mr bangur*', 'shambhunath pandit*', 'sambhunath pandit*',
    'bangur institute of neuro*', 'school of tropical medicine*', 'regional institute of ophthalmology*',
    'dr b c roy*', 'b c roy post graduate*', 'lady dufferin*', 'beleghata*', 'college of medicine and sagore dutta*',
  ],
  hyderabad: [
    'osmania general*', 'osmania hospital*', '^gandhi hospital*', '^gandhi medical college*', '^gandhi general*',
    'niloufer*', 'sarojini devi*', 'mnj institute*', 'm n j institute*', 'mehdi nawaz jung*',
    'nizam s institute of medical*', 'nizams institute of medical*', 'fever hospital*', 'sir ronald ross*',
    '^institute of mental health*', 'king koti district*', 'king koti hospital*',
  ],
  lucknow: [
    'king george s medical*', 'king georges medical*', 'kgmu*', 'k g m u*', 'gandhi memorial and associated*',
    'queen mary*', 'sanjay gandhi post graduate*', 'sanjay gandhi postgraduate*', 'ram manohar lohia*', 'rmlims*',
    'balrampur*', 'lok bandhu*', 'lokbandhu*', 'shyama prasad mukherjee*', 'ram sagar mishra*', 'rani laxmi bai*',
    'rani lakshmi bai*', 'bhau rao deoras*', 'bhaurao deoras*', 'veerangana avantibai*', 'veerangana avanti bai*',
    'dufferin*', 'jhalkari bai*', 'veerangana jhalkari*',
  ],
  jaipur: [
    'sawai man singh*', 'sawai mansingh*', 'sms hospital*', 'sms medical*', 's m s hospital*', 's m s medical*',
    'sms trauma*', 'j k lon*', 'jk lon*', 'kanwatia*', 'jaipuria hospital*', 'rukmani devi beni prasad*',
    'r d b p jaipuria*', 'rdbp jaipuria*', '^zanana hospital*', '^mahila chikitsalaya*', 'gangori*',
    'satellite hospital*',
  ],
};
