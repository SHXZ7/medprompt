import unittest

from pydantic import ValidationError
from fastapi import HTTPException
from panel_service import Panel, assess, validate


class PanelChecks(unittest.TestCase):
    panel = [('Sodium', 'within'), ('Hemoglobin', 'below'), ('Ferritin', 'unresolved')]
    answer = '''Discuss results outside the interval and check incomplete results.
Sodium | within | Sodium helps regulate the balance of water in the body.
Hemoglobin | below | Hemoglobin carries oxygen in red blood cells.
Ferritin | unresolved | Check the original report.
How does this fit with the rest of my blood count?'''

    def test_exact_output(self):
        result = validate(self.panel, self.answer)
        self.assertEqual(result['focus'], 'Hemoglobin')
        self.assertEqual(result['explanations'][-1], 'Check the original report.')

    def test_reject_untrusted_text(self):
        for changed in [self.answer.replace('within', 'below'),
                        self.answer.replace('unresolved', 'within'),
                        self.answer.replace('Sodium |', 'Glucose |'),
                        self.answer.replace('Check the original report.', 'Take iron.'),
                        self.answer.replace('below', '11.5 g/dL'),
                        self.answer.replace('Discuss results outside the interval and check incomplete results.', 'Review these results in context.'),
                        self.answer + '\nYou have anemia.', self.answer.split('\n', 1)[1], '']:
            self.assertIsNone(validate(self.panel, changed))

    def test_limits_before_inference(self):
        for rows in [[], self.panel * 2, [('Sodium', 'unknown')]]:
            with self.assertRaises(ValidationError):
                Panel(rows=rows)
        for rows in [[('other', 'above')], [('Sodium', 'above'), ('Sodium', 'below')]]:
            with self.assertRaises(HTTPException) as error:
                assess(Panel(rows=rows))
            self.assertEqual(error.exception.status_code, 400)


if __name__ == '__main__':
    unittest.main()
