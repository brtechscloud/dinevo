import { emptySupplier, type Data, type Supplier } from './model'

type Props = {
  data: Data
  profile: Supplier | undefined
  setProfile: (value: Supplier | undefined) => void
  busy: boolean
  onSave: () => Promise<void>
}
export function SupplierProfiles({ data, profile, setProfile, busy, onSave }: Props) {
  return (
    <details>
      <summary>Furnizori</summary>
      <button type="button" onClick={() => setProfile(emptySupplier())}>
        Adaugă furnizor
      </button>
      {data.suppliers.map((s) => (
        <p key={s.id}>
          {s.name} {s.active ? '' : '· Inactiv'}{' '}
          <button
            type="button"
            onClick={() => setProfile({ ...s, ingredients: [...s.ingredients] })}
          >
            Editează
          </button>
        </p>
      ))}
      {profile && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void onSave()
          }}
        >
          {(['name', 'contact', 'email', 'terms'] as const).map((field, n) => (
            <label key={field}>
              {
                [
                  'Denumire',
                  'Persoană de contact',
                  'E-mail',
                  'Condiții de livrare și plată (inclusiv termenul în zile)',
                ][n]
              }
              <input
                required={field === 'name'}
                type={field === 'email' ? 'email' : 'text'}
                maxLength={field === 'email' ? 254 : field === 'terms' ? 500 : 100}
                value={profile[field]}
                onChange={(e) => setProfile({ ...profile, [field]: e.target.value })}
              />
            </label>
          ))}
          <label>
            <input
              type="checkbox"
              checked={profile.active}
              onChange={(e) => setProfile({ ...profile, active: e.target.checked })}
            />{' '}
            Activ
          </label>
          <fieldset>
            <legend>Ingrediente furnizate</legend>
            {data.ingredients.map((i) => (
              <label key={i.id}>
                <input
                  type="checkbox"
                  checked={profile.ingredients.includes(i.id)}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      ingredients: e.target.checked
                        ? [...profile.ingredients, i.id]
                        : profile.ingredients.filter((id) => id !== i.id),
                    })
                  }
                />{' '}
                {i.name} · {i.unit}
              </label>
            ))}
          </fieldset>
          <button disabled={busy}>Salvează furnizorul</button>{' '}
          <button type="button" onClick={() => setProfile(undefined)}>
            Renunță
          </button>
        </form>
      )}
    </details>
  )
}
