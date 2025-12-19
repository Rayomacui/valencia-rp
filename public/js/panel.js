document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', (e) => {
    e.preventDefault();
    document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));
    item.classList.add('active');
    
    const targetId = item.getAttribute('href');
    if (targetId === '#inicio') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      const targetElement = document.querySelector(targetId);
      if (targetElement) targetElement.scrollIntoView({ behavior: 'smooth' });
    }
  });
});

setInterval(async () => {
  try {
    const response = await fetch('/panel/api/user-data');
    const data = await response.json();
    if (data.success) updateMoney(data.data.economia);
  } catch (error) {
    console.error('Error:', error);
  }
}, 30000);

function updateMoney(economia) {
  const efectivo = document.querySelector('.money-card:nth-child(2) h3');
  const banco = document.querySelector('.money-card:nth-child(3) h3');
  if (efectivo) efectivo.textContent = economia.efectivo + '€';
  if (banco) banco.textContent = economia.banco + '€';
}